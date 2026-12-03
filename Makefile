# SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
# SPDX-License-Identifier: Apache-2.0
#
# Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

# Chạy được từ bất kỳ thư mục nào: make -f /đường/dẫn/Makefile up
ROOT    := $(dir $(abspath $(lastword $(MAKEFILE_LIST))))
COMPOSE := docker compose --env-file $(ROOT).env -f $(ROOT)infra/compose/docker-compose.yml

.PHONY: help up down reset ps logs config release migrate seed import-nhan-vien backup restore test test-stack n8n-reload

help:
	@echo "make up       - dựng Tầng 1 và web/API (cần .env)"
	@echo "make down     - dừng, giữ dữ liệu"
	@echo "make reset    - dừng, xóa dữ liệu và dựng lại từ đầu"
	@echo "make ps       - trạng thái các dịch vụ"
	@echo "make logs     - xem nhật ký (SERVICE=tên-dịch-vụ để lọc)"
	@echo "make release VERSION=x.y.z - tạo gói .tar.gz bằng git archive"
	@echo "make migrate  - áp dụng migration mới, giữ dữ liệu"
	@echo "make seed     - sinh dữ liệu demo (dry-run; dùng SEED_ARGS để thêm tham số)"
	@echo "make backup   - sao lưu CSDL và tệp đính kèm vào BACKUP_DIR (giữ BACKUP_KEEP bản)"
	@echo "make restore BACKUP=thư-mục - XÓA dữ liệu hiện tại và khôi phục từ bản sao"
	@echo "make import-nhan-vien CSV=tệp.csv - nhập nhân viên vào Keycloak (chạy thử; NV_ARGS=--thuc-hien ... để ghi)"
	@echo "make test     - build và kiểm thử API/web"
	@echo "make test-stack - kiểm chứng Keycloak/APISIX/API/PostgREST/n8n thật"

$(ROOT).env:
	@echo "Thiếu .env. Chạy: cp .env.example .env" && exit 1

up: $(ROOT).env
	node "$(ROOT)scripts/dxdesk.mjs" up

migrate: $(ROOT).env
	$(COMPOSE) exec -T postgres sh /docker-entrypoint-initdb.d/02-migrations.sh

seed:
	node "$(ROOT)scripts/dxdesk.mjs" seed $(SEED_ARGS)

import-nhan-vien: $(ROOT).env
	node "$(ROOT)scripts/dxdesk.mjs" import-nhan-vien "$(CSV)" $(NV_ARGS)

test:
	npm --prefix $(ROOT)apps/api ci
	npm --prefix $(ROOT)apps/api test
	npm --prefix $(ROOT)apps/web ci
	npm --prefix $(ROOT)apps/web run build
	npm --prefix $(ROOT)apps/web test
	npm --prefix $(ROOT)apps/device-request ci
	npm --prefix $(ROOT)apps/device-request run build
	npm --prefix $(ROOT)apps/device-request test

test-stack: $(ROOT).env
	node $(ROOT)scripts/stack-test.mjs

n8n-reload: $(ROOT).env
	$(COMPOSE) stop n8n
	$(COMPOSE) run --rm --no-deps n8n-import
	$(COMPOSE) run --rm --no-deps n8n-publish
	$(COMPOSE) up -d --wait n8n

down: $(ROOT).env
	$(COMPOSE) down

reset: $(ROOT).env
	$(COMPOSE) down -v --remove-orphans
	rm -f $(ROOT)infra/seaweedfs/s3.json $(ROOT)infra/postgrest/jwks.json
	$(MAKE) -f $(ROOT)Makefile up

backup: $(ROOT).env
	node "$(ROOT)scripts/dxdesk.mjs" backup

restore: $(ROOT).env
	node "$(ROOT)scripts/dxdesk.mjs" restore "$(BACKUP)" --xac-nhan

ps: $(ROOT).env
	$(COMPOSE) ps

logs: $(ROOT).env
	$(COMPOSE) logs -f --tail=100 $(SERVICE)

config: $(ROOT).env
	$(COMPOSE) config -q

release:
	@test -n "$(VERSION)" || (echo "Dùng: make release VERSION=0.1.0" && exit 1)
	git -C $(ROOT) archive --format=tar.gz --prefix=dx-desk-$(VERSION)/ -o $(ROOT)dx-desk-$(VERSION).tar.gz v$(VERSION)
	@echo "Đã tạo dx-desk-$(VERSION).tar.gz"
