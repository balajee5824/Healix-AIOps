/**
 * Centralized Global Layering & Z-Index Architecture for Healix AIOps Platform
 * 
 * Strict Hierarchy:
 * 0-10:   Base application canvas & elevated page content
 * 30:     Sidebar navigation (persistent & mobile overlay)
 * 40:     Header / top navigation bar
 * 50:     Dropdown menus (tenant selector, user menu, filter dropdowns)
 * 60:     Popovers (notifications panel, role simulator flyout)
 * 70:     Tooltips & hover hints
 * 80:     Command palettes & global search dialogs
 * 90:     Modals / dialog backdrops and containers
 * 95:     Drawer panels (side inspection drawers)
 * 100:    Toast notifications & floating system alerts
 * 105:    Floating Healix Copilot Chatbot Launcher & Panel
 */

export const Z_INDEX = {
  BASE: 'z-0',
  CONTENT: 'z-10',
  SIDEBAR: 'z-30',
  HEADER: 'z-40',
  DROPDOWN: 'z-50',
  POPOVER: 'z-60',
  TOOLTIP: 'z-70',
  COMMAND_PALETTE: 'z-80',
  MODAL_BACKDROP: 'z-90',
  MODAL: 'z-[92]',
  DRAWER_BACKDROP: 'z-[94]',
  DRAWER: 'z-[95]',
  TOAST: 'z-[100]',
  CHATBOT_LAUNCHER: 'z-[104]',
  CHATBOT_PANEL: 'z-[105]',
} as const;

export type ZIndexKey = keyof typeof Z_INDEX;
