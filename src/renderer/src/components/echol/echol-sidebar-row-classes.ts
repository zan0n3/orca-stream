// The Echol sidebar's row look, shared by channel, DM and add rows so they line up.
export const ECHOL_SIDEBAR_ROW_CLASS =
  'flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-[13px] tracking-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring'

export const ECHOL_SIDEBAR_IDLE_ROW_CLASS =
  'text-worktree-sidebar-foreground/65 hover:bg-worktree-sidebar-foreground/8 hover:text-worktree-sidebar-foreground'

// Slack's blue current row, from the theme's accent fill so plugin themes recolor it too.
export const ECHOL_SIDEBAR_SELECTED_ROW_CLASS =
  'bg-theme-accent-fill text-theme-accent-foreground hover:bg-theme-accent-fill-hover'
