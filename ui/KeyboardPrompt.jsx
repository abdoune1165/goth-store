// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {Keyboard} from '@ps5-react/core';

/**
 * Opens the console's native Keyboard dialog when available.
 * Returns the submitted string, or null if cancelled/unavailable.
 */
export async function promptText({
  title = 'Enter text',
  text = '',
  placeholder = '',
  maxLength = 512,
  type = 'default',
  enter = 'go',
  password = false,
} = {}) {
  try {
    if (!Keyboard.available || Keyboard.isOpen) return null;
    const result = await Keyboard.open({title, text, placeholder, maxLength, type, enter, password});
    if (result?.status === 'done') return result.text;
    return null;
  } catch {
    return null;
  }
}
