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

  it('wraps Tab on the last control to the first one within the same event', async () => {
    setup({ children: <button type="button">Last</button> });
    await flushFocus();

    const last = screen.getByRole('button', { name: 'Last' });

    last.focus();

    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
  });

  it('wraps Shift+Tab on the first control to the last one within the same event', async () => {
    setup({ children: <button type="button">Last</button> });
    await flushFocus();

    const first = screen.getByRole('button', { name: 'Close' });

    first.focus();

    expect(fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Last' }));
  });

  it('wraps Shift+Tab to the last control while the dialog itself holds focus', async () => {
    setup({ children: <button type="button">Last</button> });
    await flushFocus();

    expect(fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Last' }));
  });

  it('wraps Tab on the checked radio of the last group, which is its only tab stop', async () => {
    setup({
      children: (
        <>
          <input aria-label="Checked" defaultChecked name="group" type="radio" />
          <input aria-label="Unchecked" name="group" type="radio" />
        </>
      ),
    });
    await flushFocus();

    const checked = screen.getByRole('radio', { name: 'Checked' });

    checked.focus();

    expect(fireEvent.keyDown(checked, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
  });

  it('leaves Tab between two controls to the browser', async () => {
    setup({ children: <button type="button">Last</button> });
    await flushFocus();

    const first = screen.getByRole('button', { name: 'Close' });

    first.focus();

    expect(fireEvent.keyDown(first, { key: 'Tab' })).toBe(true);
    expect(document.activeElement).toBe(first);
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

function createModal({ children = 'Content', ...props }: Partial<ComponentProps<typeof Modal>> = {}) {
  return (
    <Modal isOpen title="Title" onClose={noop} {...props}>
      {children}
    </Modal>
  );
}

function setup(props: Partial<ComponentProps<typeof Modal>> = {}) {
  return renderWithStore(createModal(props));
}
