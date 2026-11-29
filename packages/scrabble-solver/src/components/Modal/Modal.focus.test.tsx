import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, mock } from 'bun:test';
import { type ComponentProps } from 'react';

import { noop } from '../../lib/noop';
import { renderWithStore } from '../../test/render';

import { Modal } from './Modal';

describe('Modal focus', () => {
  it('moves focus into the dialog when it opens', async () => {
    setup();
    await flushFocus();

    expect(document.activeElement).toBe(screen.getByRole('dialog'));
  });

  it('wraps focus to the first control when Tab moves past the last one', async () => {
    setup();
    await flushFocus();

    getFocusGuards(screen.getByRole('dialog')).after.focus();
    await flushFocus();

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
  });

  it('wraps focus inside its own modal when modals are stacked', async () => {
    setup({ title: 'First' });
    setup({ title: 'Second' });
    await flushFocus();

    const second = screen.getByRole('dialog', { name: 'Second' });

    getFocusGuards(second).after.focus();
    await flushFocus();

    expect(second.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close');
  });

  it('hides the page behind it from assistive technology while open', () => {
    const page = document.body.appendChild(document.createElement('main'));
    const { rerender } = setup();

    expect(page.getAttribute('aria-hidden')).toBe('true');

    rerender(createModal({ isOpen: false }));

    expect(page.hasAttribute('aria-hidden')).toBe(false);
    page.remove();
  });

  it('returns focus to the element that opened it as soon as it starts closing', async () => {
    const trigger = document.body.appendChild(document.createElement('button'));

    trigger.focus();

    const { rerender } = setup();

    await flushFocus();
    rerender(createModal({ isOpen: false }));
    await flushFocus();

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('closes on Escape pressed inside it, without telling the modals below', () => {
    const onClose = mock();
    const onCloseBelow = mock();

    setup({ onClose: onCloseBelow, title: 'Below' });
    setup({ onClose, title: 'Above' });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Above' }), { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCloseBelow).toHaveBeenCalledTimes(0);
  });
});

async function flushFocus(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

function getFocusGuards(dialog: HTMLElement): { after: HTMLElement; before: HTMLElement } {
  return {
    after: dialog.nextElementSibling as HTMLElement,
    before: dialog.previousElementSibling as HTMLElement,
  };
}

function createModal(props: Partial<ComponentProps<typeof Modal>> = {}) {
  return (
    <Modal isOpen title="Title" onClose={noop} {...props}>
      Content
    </Modal>
  );
}

function setup(props: Partial<ComponentProps<typeof Modal>> = {}) {
  return renderWithStore(createModal(props));
}
