import type { TuiAgent } from './tui-agent'
import type { TuiAgentConfigSource } from './tui-agent-config-types'

/** orca-stream: `claude-kimi` execs Claude Code against Kimi's Anthropic-compatible API, so it
 *  shares Claude's launch contract and only swaps the command it runs. */
export function withClaudeKimi(
  sources: Record<Exclude<TuiAgent, 'claude-kimi'>, TuiAgentConfigSource>
): Record<TuiAgent, TuiAgentConfigSource> {
  return {
    ...sources,
    'claude-kimi': {
      ...sources.claude,
      detectCmd: 'claude-kimi',
      launchCmd: 'claude-kimi',
      expectedProcess: 'claude'
    }
  }
}
