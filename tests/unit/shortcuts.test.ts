import { describe, expect, it } from 'vitest';
import {
  formatToolTitle,
  resolveToolForKeyCode,
  stepZoomPercent,
} from '../../src/components/bpwin/shortcuts';

describe('Modern UX shortcuts and zoom helpers', () => {
  it('resolves layout-independent physical key codes per diagram notation', () => {
    expect(resolveToolForKeyCode('KeyV', 'IDEF0')).toBe('select');
    expect(resolveToolForKeyCode('KeyR', 'IDEF0')).toBe('activity');
    expect(resolveToolForKeyCode('KeyA', 'IDEF0')).toBe('arrow');
    expect(resolveToolForKeyCode('KeyL', 'IDEF0')).toBe('arrow');
    expect(resolveToolForKeyCode('KeyT', 'IDEF0')).toBe('note');
    expect(resolveToolForKeyCode('KeyS', 'IDEF0')).toBe('squiggle');
    expect(resolveToolForKeyCode('KeyU', 'IDEF0')).toBe('tunnel');
    expect(resolveToolForKeyCode('KeyI', 'IDEF0')).toBe('borderArrow');
    expect(resolveToolForKeyCode('KeyE', 'IDEF0')).toBeNull();

    expect(resolveToolForKeyCode('KeyR', 'DFD')).toBe('process');
    expect(resolveToolForKeyCode('KeyE', 'DFD')).toBe('external');
    expect(resolveToolForKeyCode('KeyD', 'DFD')).toBe('store');
    expect(resolveToolForKeyCode('KeyA', 'DFD')).toBe('dataFlow');
    expect(resolveToolForKeyCode('KeyO', 'DFD')).toBe('dataFlowBidirectional');

    expect(resolveToolForKeyCode('KeyR', 'IDEF3')).toBe('uow');
    expect(resolveToolForKeyCode('KeyJ', 'IDEF3')).toBe('junction');
    expect(resolveToolForKeyCode('KeyF', 'IDEF3')).toBe('referent');
    expect(resolveToolForKeyCode('KeyA', 'IDEF3')).toBe('precedence');
    expect(resolveToolForKeyCode('KeyO', 'IDEF3')).toBe('objectFlow');
    expect(resolveToolForKeyCode('KeyK', 'IDEF3')).toBe('relational');

    expect(resolveToolForKeyCode('KeyR', 'IDEF3_OSTN')).toBe('objectState');
    expect(resolveToolForKeyCode('KeyA', 'IDEF3_OSTN')).toBe('stateTransition');
    expect(resolveToolForKeyCode('KeyR', 'ORG_CHART')).toBe('orgUnit');
    expect(resolveToolForKeyCode('KeyA', 'ORG_CHART')).toBe('orgLink');

    expect(resolveToolForKeyCode('KeyV', 'NODE_TREE')).toBe('select');
    expect(resolveToolForKeyCode('KeyR', 'NODE_TREE')).toBeNull();
    expect(resolveToolForKeyCode('KeyA', 'TEXT_ONLY')).toBeNull();
  });

  it('formats tool titles with shortcut hints and steps zoom cleanly within bounds', () => {
    expect(formatToolTitle('Выбор', 'select')).toBe('Выбор (V)');
    expect(formatToolTitle('Ветвление', 'branch')).toBe('Ветвление');

    expect(stepZoomPercent(84, 1)).toBe(100);
    expect(stepZoomPercent(100, 1)).toBe(125);
    expect(stepZoomPercent(200, 1)).toBe(200);
    expect(stepZoomPercent(84, -1)).toBe(75);
    expect(stepZoomPercent(25, -1)).toBe(25);
  });
});
