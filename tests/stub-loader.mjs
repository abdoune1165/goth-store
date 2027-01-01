// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {register} from 'node:module';

const mockUrl = new URL('./mock-core.mjs', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`
  export async function resolve(specifier, context, nextResolve) {
    if (specifier === '@ps5-react/core') {
      return { url: ${JSON.stringify(mockUrl)}, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  }
`)}`);
