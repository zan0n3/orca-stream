// Matches dark-mode --callout-note in src/renderer/src/assets/main.css without bundling the full stylesheet in main.
const ASSISTANT_COLOR = '#4493f8'

// Why a separate page: this is the streamer's own chat window (reader=1), not an OBS graphic.
export const STREAM_CHAT_DASHBOARD_STYLES = `
:root {
  color-scheme: dark;
  --bg: #0e0e10; --panel: #18181b; --raised: #1f1f23; --line: #2f2f35;
  --text: #efeff1; --muted: #adadb8; --accent: #a970ff; --live: #eb0400; --error: #f87171;
  --callout-note: ${ASSISTANT_COLOR};
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: var(--bg); color: var(--text); }
body { font: 500 17px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; display: flex; flex-direction: column; overflow: hidden; }
header { display: flex; align-items: center; gap: 16px; padding: 12px 18px; background: var(--panel); border-bottom: 1px solid var(--line); min-width: 0; }
.badge { flex: none; font: 700 13px/1 system-ui, sans-serif; letter-spacing: 0.06em; padding: 5px 8px; border-radius: 4px; background: var(--raised); color: var(--muted); }
.badge.live { background: var(--live); color: #fff; }
.heading { min-width: 0; flex: 1; }
.heading-top { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
#channel { font-weight: 700; font-size: 20px; }
#uptime, #connection, #category { color: var(--muted); font-size: 14px; }
#title { color: var(--muted); font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#privacy { flex: none; font: 700 15px/1 system-ui, sans-serif; color: var(--text); background: var(--raised); border: 1px solid var(--line); border-radius: 6px; padding: 10px 14px; cursor: pointer; }
#privacy:disabled { opacity: 0.6; cursor: default; }
#privacy[hidden] { display: none; }
body.blurred header { background: #3b0d0d; border-bottom-color: var(--live); }
body.blurred #privacy { background: var(--live); border-color: var(--live); color: #fff; }
#privacy-error { color: var(--error); font-size: 13px; max-width: 280px; }
#privacy-error:empty { display: none; }
#layout { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 320px; }
#chat-col { position: relative; display: flex; flex-direction: column; min-height: 0; min-width: 0; }
#messages { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 18px; }
.msg { padding: 3px 0; overflow-wrap: anywhere; }
.msg .name { font-weight: 700; }
.plat { display: inline-block; margin-right: 6px; padding: 1px 5px; border-radius: 3px; font: 800 11px/1.4 system-ui, sans-serif; vertical-align: 2px; color: #fff; background: #ff0033; }
.msg.action .text { font-style: italic; }
.msg.assistant .text { color: var(--callout-note); }
.empty { color: var(--muted); text-align: center; padding-top: 24px; font-size: 15px; }
#jump { position: absolute; left: 50%; bottom: 84px; transform: translateX(-50%); font: inherit; font-size: 14px; color: var(--text); background: var(--raised); border: 1px solid var(--line); border-radius: 999px; padding: 6px 14px; cursor: pointer; }
#jump[hidden] { display: none; }
#composer { padding: 10px 18px 14px; border-top: 1px solid var(--line); background: var(--panel); display: flex; flex-direction: column; gap: 4px; }
#composer input { font: inherit; color: var(--text); background: var(--raised); border: 1px solid var(--line); border-radius: 6px; padding: 10px 12px; outline: none; }
#composer input:focus { border-color: var(--accent); }
#composer input:disabled { opacity: 0.6; }
#composer-status { font-size: 13px; color: var(--error); }
#composer-status:empty { display: none; }
aside { border-left: 1px solid var(--line); background: var(--panel); display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: var(--line); border-bottom: 1px solid var(--line); }
.tile { background: var(--panel); padding: 12px 14px; }
.tile-value { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
.tile-label { color: var(--muted); font-size: 13px; }
.tile.viewers .tile-value { color: var(--accent); }
.section { padding: 12px 14px 4px; display: flex; justify-content: space-between; color: var(--muted); font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
#agents { padding: 0 14px 8px; display: flex; flex-direction: column; gap: 6px; font-size: 15px; }
.agent { display: flex; align-items: center; gap: 8px; min-width: 0; }
.agent .label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dot { width: 9px; height: 9px; border-radius: 50%; flex: none; background: #94a3b8; }
.state-working .dot { background: #4ade80; animation: pulse 1.4s ease-in-out infinite; }
.state-blocked .dot, .state-waiting .dot { background: #fbbf24; }
.meta { color: var(--muted); }
#chatters { flex: 1; min-height: 0; overflow-y: auto; margin: 0; padding: 0 14px 12px; list-style: none; font-size: 15px; }
#chatters li { padding: 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.note { color: var(--muted); font-size: 14px; padding: 0 14px 10px; }
.note:empty { display: none; }
@keyframes pulse { 50% { opacity: 0.35; } }
@media (max-width: 760px) {
  #layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  aside { order: -1; border-left: 0; border-bottom: 1px solid var(--line); max-height: 40vh; }
  .tiles { grid-template-columns: repeat(4, 1fr); }
}
`
