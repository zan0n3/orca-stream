import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'
import { TEXT_FILE } from './slack'

const ECHOL_NOTES = [
  'An Echol channel is a bot group: the same room Orca shows, on the computer that runs the command (or the server --environment names).',
  '--channel takes a channel id, or its name in any case, with or without the #.'
]

export const ECHOL_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['echol', 'channels'],
    summary: 'List your Echol channels: their bots, who answers, and the latest message',
    usage: 'orca echol channels [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: ECHOL_NOTES
  },
  {
    path: ['echol', 'create'],
    summary: 'Make a channel and bring bots into it',
    usage:
      'orca echol create --name <name> --bot <name|id>... [--reply all|mentions|<bot>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name', 'bot', 'reply'],
    repeatableFlags: ['bot'],
    notes: [
      ...ECHOL_NOTES,
      'Repeat --bot for each bot; they must be bots of this computer, as `orca bot list` shows them.',
      '--reply says who answers a post that @mentions no one: all, only @mentioned bots (mentions), or one bot. Without it the first --bot answers.'
    ]
  },
  {
    path: ['echol', 'post'],
    summary: 'Post in a channel as yourself; --wait prints what each bot answers',
    usage:
      'orca echol post --channel <name|id> (--text <text> | --text-file <path|->) [--thread <id>] [--wait [--timeout <seconds>]] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'channel', 'text', 'text-file', 'thread', 'wait', 'timeout'],
    notes: [
      ...ECHOL_NOTES,
      'Bots answer as the channel’s reply setting says; @Name in the text asks that bot too.',
      '--wait returns once every bot it asked has finished, hand-offs between them included, and prints each one’s answer. --timeout is in seconds (default 300, at most 3600); a timeout leaves the post standing, and its answers still land in the channel.',
      TEXT_FILE
    ]
  },
  {
    path: ['echol', 'read'],
    summary: 'Read a channel’s recent messages and the bots’ answers, oldest first',
    usage: 'orca echol read --channel <name|id> [--thread <id>] [--limit <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'channel', 'thread', 'limit'],
    notes: [...ECHOL_NOTES, '--limit is how many messages, the newest ones (default 20).']
  },
  {
    path: ['echol', 'add-bot'],
    summary: 'Bring bots into a channel',
    usage: 'orca echol add-bot --channel <name|id> --bot <name|id>... [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'channel', 'bot'],
    repeatableFlags: ['bot'],
    notes: [...ECHOL_NOTES, 'A bot that joins sees what was said before it joined.']
  },
  {
    path: ['echol', 'remove-bot'],
    summary: 'Take bots out of a channel',
    usage: 'orca echol remove-bot --channel <name|id> --bot <name|id>... [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'channel', 'bot'],
    repeatableFlags: ['bot'],
    notes: [
      ...ECHOL_NOTES,
      'Their answers stay in the channel. A channel keeps at least one bot of this computer.'
    ]
  },
  {
    path: ['echol', 'threads'],
    summary: 'List a channel’s threads',
    usage: 'orca echol threads --channel <name|id> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'channel'],
    notes: [...ECHOL_NOTES, 'Pass a thread’s id to --thread to post in or read it.']
  },
  {
    path: ['echol', 'new-thread'],
    summary: 'Start a thread in a channel: each bot starts it fresh',
    usage: 'orca echol new-thread --channel <name|id> [--title <text>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'channel', 'title'],
    notes: [
      ...ECHOL_NOTES,
      'Without --title, its first post names it. Titles are cut to 80 characters.'
    ]
  }
]
