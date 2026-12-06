// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import 'reflect-metadata';
import {
  ArgumentsHost, BadRequestException, Catch, ExceptionFilter, HttpException, Module,
  PayloadTooLargeException, ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import type { ErrorRequestHandler, Response } from 'express';
import { JwtGuard } from './auth';
import { Database } from './database';
import { AttachmentLinksController, AttachmentContentController } from './downloads';
import { AttachmentsController, DeskController, HealthController, workflowExceptionForCode } from './controllers';
import { DeviceHandoverContentController, DeviceHandoverController } from './handover';
import { AutomationGuard } from './service-auth';
import { AutomationController, WorkQueueController } from './week4';
import { KnowledgeController } from './knowledge';
import { AnalyticsController } from './analytics';
import { AnalyticsAnalysisService } from './analytics-analysis';
import { LinkedDataController } from './linked-data';
import { OutboxDispatcher } from './outbox-dispatcher';
import { AssistantToolsController } from './assistant-tools';
import { AgentReadController } from './agent-tools';
import { TicketAiSuggestionController } from './ticket-ai-suggestion';
import { AssistantSessionsController, InternalAssistantSessionsController } from './assistant-sessions';
import { EmployeeImportController, EmployeeImportService, ImportFailure } from './employee-import';
import { NotificationsController } from './notifications';

@Catch()
class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    if (error instanceof ImportFailure) {
      // Thông báo ImportFailure là chuỗi tiếng Việt cố định (không chứa phản hồi thô của Keycloak).
      const status = error.status ?? 502;
      response.status(status).json({ statusCode: status, message: error.message });
      return;
    }
    const code = (error as { code?: string })?.code;
    // W3-01: trigger guard máy trạng thái raise SQLSTATE 4500x -> thông báo cố định
    // tiếng Việt, không bao giờ chuyển raw message/SQL từ PostgreSQL ra client.
    const workflow = workflowExceptionForCode(code);
    if (workflow) {
      response.status(workflow.status).json({ statusCode: workflow.status, message: workflow.message });
    } else if (code === '42501') {
      response.status(403).json({ statusCode: 403, message: 'Bạn không có quyền thực hiện thao tác này.' });
    } else if (['23503', '23514', '22P02', '23502', '22023', '22007', '22008'].includes(code ?? '')) {
      // 22007/22008: ngày đúng dạng YYYY-MM-DD nhưng không tồn tại (vd 2026-02-31) trong bộ lọc created_from/created_to.
      response.status(400).json({ statusCode: 400, message: 'Dữ liệu không hợp lệ. Kiểm tra danh mục và các trường bắt buộc.' });
    } else if (code === '23505') {
      response.status(409).json({ statusCode: 409, message: 'Dữ liệu đã tồn tại.' });
    } else {
      console.error('Request failed', { code: code ?? 'internal' });
      response.status(500).json({ statusCode: 500, message: 'Không thể xử lý yêu cầu. Vui lòng thử lại.' });
    }
  }
}

@Module({
  controllers: [HealthController, DeskController, AttachmentsController, AttachmentLinksController, AttachmentContentController,
    WorkQueueController, AutomationController, KnowledgeController, AnalyticsController,
    DeviceHandoverController, DeviceHandoverContentController, LinkedDataController, AgentReadController, AssistantToolsController, TicketAiSuggestionController,
    AssistantSessionsController, InternalAssistantSessionsController, EmployeeImportController, NotificationsController],
  providers: [Database, JwtGuard, AutomationGuard, OutboxDispatcher, EmployeeImportService, AnalyticsAnalysisService],
})
export class AppModule {}

// Normalize parser errors before Nest wraps SyntaxError and loses its body-parser type.
// Never return the parser's message/body or accept arbitrary error.status from other layers.
const jsonErrors: ErrorRequestHandler = (error: unknown, _request, _response, next) => {
  const type = (error as { type?: string } | null)?.type;
  if (type === 'entity.too.large') {
    next(new PayloadTooLargeException('Nội dung yêu cầu vượt quá giới hạn 16 MiB.'));
  } else if (type === 'entity.parse.failed') {
    next(new BadRequestException('Nội dung JSON không hợp lệ.'));
  } else {
    next(error);
  }
};

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule, { logger: ['error', 'warn'], bodyParser: false },
  );
  // Tệp đính kèm đi nền base64 trong JSON: 10 MiB nhị phân ~ 13.98 MB base64, nên trần
  // body parser phải lớn hơn mặc định 100kb; giới hạn 10 MiB thật vẫn được áp ở controller.
  app.use(json({ limit: '16mb' }));
  app.use(jsonErrors);
  app.useGlobalPipes(new ValidationPipe({
    transform: true, whitelist: true, forbidNonWhitelisted: true,
  }));
  app.useGlobalFilters(new Errors());
  app.enableShutdownHooks();
  // All browser requests use same-origin APISIX. No wildcard CORS.
  return app;
}
