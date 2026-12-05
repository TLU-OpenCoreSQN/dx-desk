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

import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { useModuleEnabled } from '../../ModuleContext';
import { DeviceRequestPage } from './DeviceRequestPage';

/** Preserve existing links, including the employee's device submission form. */
export function DeviceRequestRoute() {
  const { roles } = useAuth();
  const deskEnabled = useModuleEnabled('desk');
  const [params] = useSearchParams();
  const isStaff = roles.includes('Agent') || roles.includes('Manager');
  if (deskEnabled && isStaff) {
    const next = new URLSearchParams(params);
    next.set('loai', 'thiet-bi');
    return <Navigate to={`/tickets?${next}`} replace />;
  }
  return <DeviceRequestPage showDeviceAppLink={isStaff} />;
}
