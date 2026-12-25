// Local assets only: no CDN scripts, fonts, analytics, or CSS runtime required.
export const MODERN_LAYOUT_CSS = `
:root{--sw-border:#e2e8f0;--sw-muted:#53657b;--sw-surface:#fff;--sw-bg:#f4f7fb;--sw-focus:#355fce;color-scheme:light}
body{background:var(--sw-bg);line-height:1.6}main{max-width:1480px;margin:0 auto;padding:24px}
body.connected header{padding:4px 0 16px;gap:12px}body.connected header h1{font-size:21px;margin:0}body.connected header>div>p{display:none}body.connected header #state{font-size:12px}
article,.output-card{background:var(--sw-surface);border:1px solid var(--sw-border);box-shadow:0 2px 8px #172c4510;border-radius:14px;padding:22px;margin:0 0 20px}
#workspace{align-items:start;gap:24px}#workspace[hidden]{display:none!important}#workspace aside{position:sticky;top:18px;background:var(--sw-surface);border:1px solid var(--sw-border);border-radius:14px;padding:12px}
.workspace-content{min-width:0}.workspace-toolbar{background:var(--sw-bg);position:sticky;top:0;z-index:5;padding:12px 0;align-items:center}#dirty{font-size:12px;margin:0 0 20px}.toolbar-actions,.tab-actions,.form-actions{gap:8px}
nav a[aria-current=page]{background:#edf2ff;color:#234cb6;border-radius:8px;font-weight:650}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,a:focus-visible{outline:3px solid #7193f0;outline-offset:2px}
button{border-radius:8px;min-height:38px}input:not([type=checkbox]):not([type=file]),select,textarea{border-radius:8px;padding:9px 11px;border:1px solid #cbd5e1;min-width:0}input:not([type=checkbox]),select,textarea{max-width:100%}
.node-row{border:1px solid var(--sw-border);border-radius:12px;padding:16px;margin:12px 0;background:var(--sw-surface)}.mini-actions{display:flex;flex-wrap:wrap;gap:8px}.mini-actions button{margin:0}
.compact-form{max-width:880px;gap:16px}.source-selection{max-height:400px;overflow:auto}.source-selection>label{display:flex;gap:8px;padding:5px 0}.output-config{max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}
.subscription-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:18px 0}.subscription-overview>div{border:1px solid var(--sw-border);background:#f8faff;border-radius:10px;padding:12px}.subscription-overview strong{display:block;font-size:24px}.subscription-overview span{font-size:12px;color:var(--sw-muted)}
.list-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px}.list-toolbar p{margin:0}.list-toolbar button{flex-shrink:0}.subscription-list>article[hidden]{display:none}
#nav-toggle{display:none}
.access-permissions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:14px;background:#f6f8fc;border-radius:10px}.access-permissions[hidden]{display:none}.access-key{border-top:1px solid var(--sw-border);padding:16px 0;overflow-wrap:anywhere}.access-key h3{margin:0 0 8px}.access-key .badge{margin:0 8px 8px 0}.access-key button{margin-top:8px}
.auth{max-width:620px;margin:48px auto;padding:28px;border:1px solid var(--sw-border);border-radius:16px;background:#fff;display:grid;gap:14px}.auth input{width:100%;box-sizing:border-box}.auth button{width:100%;margin:0}
body.connected>.login-brand,body.connected main>.login-brand{display:none}.login-brand{text-align:center;padding:32px 0 0}.auth h2{margin:0;font-size:20px}.auth{max-width:420px;margin:24px auto}.settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.settings-tile{display:block;background:#fff;border:1px solid var(--sw-border);border-radius:12px;padding:20px;text-decoration:none;color:inherit}.settings-tile:hover{border-color:#9ab0dd;background:#fafcff}.settings-tile h3{font-size:16px;margin:0 0 8px}.settings-tile p{font-size:13px;color:var(--sw-muted);margin:0}.account-actions{margin-top:24px;padding:20px;background:#fff;border:1px solid var(--sw-border);border-radius:12px}.account-actions h3{margin:0 0 12px;font-size:16px}.settings-back{display:inline-block;margin:0 0 16px;color:var(--sw-focus);text-decoration:none}#auth-expired[hidden]{display:none}#auth-expired button{margin-left:12px}
@media(min-width:1000px){#workspace{display:grid;grid-template-columns:190px minmax(0,1fr)}.workspace-content>[data-page]{max-width:1120px}.summary-row{padding:16px 0}.output-card{padding:22px}}
@media(min-width:1000px){#security-view{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;align-items:start}#security-view>article{margin:0}#security-view>article:first-child,#security-view>article:last-child{grid-column:1/-1}}
@media(max-width:700px){main{padding:12px}article,.output-card{padding:16px;border-radius:12px}#workspace aside{position:static;padding:8px;margin-bottom:16px}.workspace-toolbar{position:static;align-items:flex-start;gap:10px}.toolbar-actions{flex-wrap:wrap;justify-content:flex-end}.access-permissions{grid-template-columns:1fr}.source-selection{max-height:320px}.auth{margin:20px 0;padding:20px}.summary-row button{white-space:normal}.wordmark{display:none}}
@media(max-width:700px){.settings-grid{grid-template-columns:1fr}.account-actions{padding:16px}.login-brand{padding-top:16px}.auth{margin:20px auto}.workspace-toolbar{padding:8px 0 16px}#workspace aside .wordmark{display:block;font-size:16px;padding:4px 8px 10px}.settings-back{margin-bottom:12px}}
@media(max-width:700px){#workspace aside{display:grid;grid-template-columns:1fr auto;align-items:center}#workspace aside .wordmark{padding:4px 8px}#nav-toggle{display:block;margin:0;min-height:32px}#main-navigation{display:none;grid-column:1/-1}#workspace aside.menu-open #main-navigation{display:grid}.list-toolbar{align-items:flex-start}.list-toolbar p{max-width:65%}}
.node-order-list{max-height:52vh;overflow:auto}.node-order-row{display:grid;grid-template-columns:2.5em minmax(0,1fr) repeat(3,auto);gap:8px;align-items:center;cursor:grab;border-bottom:1px solid #e4eaf2;padding:8px 0}.node-order-row small,.node-order-row span{display:block;color:#52677f;font-size:12px}.node-order-row div{overflow-wrap:anywhere}.node-order-row button{min-width:34px;padding:6px}.node-order-row.drop-target{background:#eaf2ff;box-shadow:inset 0 2px #365ad7}
/* Subscription workbench */
:root{--sw-border:#dfe7e6;--sw-muted:#586b76;--sw-bg:#f5f8f7;--sw-focus:#00796d}
body.connected{background:white;color:#172831;font-size:14px}
body.connected main{padding:0;max-width:1540px}
body.connected{padding:0}
#workspace aside .wordmark span{display:block}
#main-navigation a{font-weight:500}
#main-navigation .nav-section{margin-top:7px;letter-spacing:0}
body.connected button:not(.secondary):not(#new-output){background:var(--sw-focus);color:white;border-color:var(--sw-focus)}
body.connected button.secondary,.desk-tools a{background:white;color:#233a44;border:1px solid var(--sw-border)}
body.connected button:hover,.desk-tools a:hover{filter:brightness(.96)}
body.connected #workspace{gap:0;margin-top:0}
#workspace svg{fill:none;stroke:currentColor;stroke-width:1.65;stroke-linejoin:round;stroke-linecap:round;width:17px;height:17px;flex:none}
#workspace aside{border-radius:0;top:0;background:var(--sw-bg);border:0;border-right:1px solid var(--sw-border);box-shadow:none;padding:16px 12px}
#workspace aside .wordmark{display:flex;align-items:center;gap:9px;text-decoration:none;font-weight:750;font-size:19px;color:inherit;margin:0;padding:3px 8px}
.wordmark span{width:28px;height:28px;border-radius:8px;background:linear-gradient(145deg,#00796d 33%,white 34% 39%,#00796d 40% 49%,white 50% 55%,#00796d 56% 65%,white 66% 71%,#00796d 72%)}
.wordmark .app-version{font-size:11px;line-height:1.5;font-weight:500;letter-spacing:0;color:var(--sw-muted);white-space:nowrap}
#rules-view .flow-back,#rules-view .rule-preview-actions:not([hidden]){display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px}
#rules-view .rule-preview-actions>:not(button){flex:1 0 100%;min-width:0}
#rules-view .rule-preview-actions>div:empty{display:none}
#main-navigation{gap:2px}
#main-navigation a,#main-navigation #disconnect,.nav-section{display:flex;align-items:center;gap:10px;color:inherit;padding:7px 10px;font-size:13px;border:0;text-decoration:none;border-radius:9px;margin:0;background:none;min-height:35px}
#main-navigation a svg,#disconnect svg{color:var(--sw-muted)}
#main-navigation a:hover,#main-navigation #disconnect:hover{background:#e9f0ef}
#main-navigation a[aria-current=page]{color:var(--sw-focus);background:#e4f2ef;font-weight:650}
#main-navigation a[aria-current=page] svg{color:inherit}
.nav-section{font-size:12px;font-weight:600;color:var(--sw-muted);margin-top:12px;justify-content:space-between}
#new-output{padding:0;font-size:18px;line-height:1;min-height:20px;margin:0;width:20px;color:inherit;background:none;border:0}
#output-navigation{border-left:1px solid var(--sw-border);padding-left:8px;margin-left:9px}
#output-navigation a span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#output-count{margin-left:auto;color:var(--sw-muted)}
#main-navigation #disconnect{border-top:1px solid var(--sw-border);border-radius:0;margin-top:12px;padding-top:12px;color:var(--sw-muted)}
.workspace-content{padding:0 24px 36px}
#workspace .workspace-toolbar{margin:0 -24px 22px;padding:10px 24px;background:white;border-bottom:1px solid var(--sw-border);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.workspace-toolbar>div:first-child,.desk-tools,.desk-tools a,.desk-tools button,.scope-note,.desk-title h2{display:flex;gap:8px;align-items:center}
.workspace-toolbar>div:first-child{flex-wrap:wrap;min-width:0}
.workspace-toolbar #scope,.workspace-toolbar #page-title{margin:0;font-size:13px;letter-spacing:0;overflow-wrap:anywhere}
#scope a{color:inherit;text-decoration:none}
#scope:after{content:'›';margin-left:9px;color:#7b9097}
.workspace-toolbar button{min-height:32px;margin:0;padding:5px 10px;font-size:13px}
.workspace-toolbar #open-import{border:none;color:var(--sw-focus)}
.desk-title{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:8px 0 18px}
.desk-title h2{margin:0;font-size:24px;overflow-wrap:anywhere}
.desk-title p{margin:2px 0 0;font-size:13px}
.desk-title small{font-size:12px;font-weight:500;color:var(--sw-muted);white-space:nowrap}
.desk-title small.online{color:#00795b}
.desk-title small:before{content:'●';margin-right:5px}
.desk-tools{flex-wrap:wrap}
.desk-tools a,.desk-tools button{margin:0;text-decoration:none;font-size:13px;padding:7px 12px;border-radius:9px;font-weight:600;min-height:36px}
.scope-note{font-size:13px;padding:10px 13px;background:var(--sw-bg);border-radius:9px;color:var(--sw-muted);overflow-wrap:anywhere}
.scope-note svg{color:var(--sw-focus)}
.desk-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin:20px 0}
.desk-grid h3{font-size:14px;margin:0 0 8px}
.desk-list{border:1px solid var(--sw-border);border-radius:13px;overflow:hidden}
.desk-list a{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:11px;padding:12px 14px;color:inherit;text-decoration:none;min-height:70px}
.desk-list a+a{border-top:1px solid var(--sw-border)}
.desk-list a:hover{background:var(--sw-bg)}
.desk-list small{display:block;color:var(--sw-muted);font-size:12px;margin-top:2px}
#workspace .desk-list svg:first-child{width:34px;height:34px;background:#e4f2ef;padding:8px;border-radius:9px;color:var(--sw-focus)}
#workspace .desk-grid>div+div svg:first-child{background:#f1f5f5;color:#60747c}
#workspace .desk-list svg:last-child{color:#829098;width:14px}
@media(min-width:701px){#workspace{display:grid;grid-template-columns:clamp(196px,19vw,240px) minmax(0,1fr)}#workspace aside{position:sticky;height:100vh;overflow:auto}#main-navigation{display:grid;grid-template-columns:minmax(0,1fr)}}
@media(max-width:945px){.desk-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:700px){#workspace{display:block}#workspace aside{padding:10px 12px;margin:0;border-right:none}#main-navigation{grid-template-columns:minmax(0,1fr)}.workspace-content{padding:0 14px 24px}#workspace .workspace-toolbar{margin:0 -14px 14px;padding:9px 14px}.desk-title h2{font-size:21px}.desk-list a{padding:10px;min-height:62px}.desk-tools label{width:100%}}
body:not(.connected){background:var(--sw-bg);color:#172831}
body:not(.connected) main{max-width:480px;margin:clamp(18px,12vh,130px) auto 0;padding:18px}
body:not(.connected){min-height:100vh;margin:0;padding:1px 0;box-sizing:border-box}
body:not(.connected) .login-brand{display:grid;justify-content:center;gap:2px;padding:0;text-align:center}
body:not(.connected) .auth #token:focus{outline-color:#00867844}
.login-brand .wordmark{display:flex;align-items:center;justify-content:center;gap:10px;font-size:24px;font-weight:750;letter-spacing:-.5px;color:#14262c;margin:0}
.login-brand .wordmark span{display:block;width:34px;height:34px;border-radius:10px}
.login-brand h1{font-size:14px;margin:8px 0 0;color:var(--sw-muted);font-weight:500}
body:not(.connected) .auth{padding:30px;gap:10px;border-radius:18px;border:1px solid var(--sw-border);box-shadow:0 10px 32px #19383208}
.auth h2{font-size:19px;margin:0 0 12px}.auth label{font-size:13px;margin:0}
.auth #token,.auth #connect{font-size:15px;min-height:44px;border-radius:9px;margin:0}
.auth #token:focus{outline:3px solid #00867822;border-color:var(--sw-focus)}
.auth #connect{margin-top:12px;background:var(--sw-focus);border:0;color:white}
.auth #connect:hover{background:#006659}
body:not(.connected) #notification{max-width:420px;margin:12px auto;font-size:14px;border-radius:12px}
[data-operation]:not([hidden]){position:fixed;z-index:50;top:calc(18px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 28px);margin:0;display:flex;align-items:center;gap:12px;padding:12px 16px;background:#fff;color:#223b3b;border:1px solid #d4e7e3;border-radius:16px;box-shadow:0 8px 36px #133e3821;pointer-events:none;font-size:14px}
[data-operation] p{margin:0;line-height:1.5;color:inherit}
[data-operation]::before{content:'';display:block;width:16px;height:16px;border-radius:50%;flex:none;border:2px solid #b7e1db;border-top-color:#00796d;animation:sw-progress .9s linear infinite}
body [data-operation] button.secondary{pointer-events:auto;min-height:32px;padding:5px 10px;margin:0;border:none;background:#e6f4f1;color:#006659;font-size:12px;white-space:nowrap}
@keyframes sw-progress{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){[data-operation]::before{animation:none}}
@media(max-width:700px){[data-operation]:not([hidden]){top:auto;bottom:calc(18px + env(safe-area-inset-bottom));gap:8px;padding:10px 12px;font-size:13px}body:not(.connected) .auth{padding:22px}}
/* Console surfaces and responsive reading widths */
body.connected{background:#f4f7f7;color:#172f37;--sw-focus:#00796d;--sw-bg:#f4f7f7;--sw-muted:#536c74;--sw-border:#dce6e6;--tint:#e6f4f0;--shadow:0 2px 5px #1c3d4110}
#workspace .workspace-content{background:transparent;min-height:100dvh;padding-bottom:64px}
#workspace aside{background:#fff}
#workspace [data-page]{max-width:1180px;margin-inline:auto}
#workspace .workspace-toolbar{background:#fffffffa}
#workspace #page-title{font-size:15px;color:#203940;font-weight:680}
#workspace #scope{color:#4d666e}
#workspace .hint{color:var(--sw-muted);font-size:13px;line-height:1.65;overflow-wrap:anywhere}
#workspace article:not(.sw-editor),.source-tile,#workspace .output-card,.desk-list,.desk-title, .scope-note,.workspace-empty{background:#fff;border:1px solid var(--sw-border);border-radius:15px;box-shadow:var(--shadow);min-width:0}
#workspace article:not(.sw-editor){padding:22px;margin-top:0;margin-bottom:16px}
#workspace article:not(.sw-editor)>h2{font-size:18px;line-height:1.45;margin:0 0 8px}
#workspace article:not(.sw-editor)>h2+.hint{margin:0 0 16px}
#workspace button:not(#new-output):not(#disconnect):not(.cm-button):not(.sw-switch button),#import-dialog button{border-radius:9px;letter-spacing:0;font-weight:550}
#workspace .mini-actions,#workspace .form-actions,.page-intro,.list-summary,.source-top,.source-actions,.move-source,.source-usage{display:flex;flex-wrap:wrap;align-items:center;gap:9px}
#workspace :is(.mini-actions,.form-actions) button,.page-intro button,#workspace button.panel-trigger{margin:0;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;min-height:36px;font-size:13px}
#workspace .inline-panel{padding:16px;margin:14px 0 0;background:#f5f9f9;border-radius:12px;border:1px solid var(--sw-border);min-width:0}
#workspace .inline-panel form{margin:0}
#workspace .inline-panel form+form{margin-top:16px}
#workspace .inline-panel label{font-size:13px}
#workspace .panel-trigger[aria-expanded=true],#workspace .mini-actions button[aria-expanded=true]{background:var(--tint);border-color:#8cbdb4;color:#006e60}
#workspace :is(input,textarea,select):not([type=checkbox]):not([type=radio]):not(.cm-textfield){border-radius:9px;border-color:#cddcde;color:#1c333b;background:white}
#workspace input[type=checkbox],#workspace input[type=radio],#import-dialog input{accent-color:var(--sw-focus)}
#workspace :is(input,textarea,select,button,a):focus-visible{outline:2px solid #15877b;outline-offset:2px}
#workspace .mini-actions{margin:12px 0 0}
#workspace .form-actions{margin:6px 0 0}
#workspace .flow-back{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}
#workspace .flow-back>button{margin:0}
#workspace .desk-title,.page-intro{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 16px}
#workspace .desk-title{padding:20px}
#workspace .desk-title h2{flex-wrap:wrap}
#workspace .scope-note{padding:12px 15px;box-shadow:none}
#workspace .desk-grid{margin:20px 0}
#workspace .desk-grid h3{color:#49636b;font-size:13px;margin:0 3px 8px}
#workspace .desk-list a{min-height:76px;padding:13px 16px}
#workspace .desk-list a:hover{background:#f2faf8}
#workspace .desk-list small{font-size:13px}
#workspace .desk-list a strong{font-size:15px}
#workspace .list-toolbar{margin:0 0 16px}
#workspace .list-summary{gap:12px}
.list-summary strong,.page-intro h2{font-size:21px;line-height:1.4;margin:0}
.list-summary small,.source-rank,.output-card .status-line{border-radius:99px;font-size:12px;font-weight:550;color:#53676e;padding:3px 10px;background:#eef3f4}
.list-summary small,#workspace .status-line.is-live{background:#e0f4ef;color:#006e60}
#workspace [data-subscription-cards]{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,315px),1fr));gap:16px;align-items:stretch}
#workspace .output-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;align-content:start;padding:18px;gap:12px;margin:0}
#workspace .output-card h3{display:flex;align-items:center;gap:10px;font-size:17px;line-height:1.45;overflow-wrap:anywhere;margin:0}
#workspace .output-card h3 svg{color:#00796d;background:var(--tint);border-radius:10px;padding:8px;width:35px;height:35px}
#workspace .output-card>:not(h3):not(.status-line){grid-column:1/-1;margin:0}
#workspace .output-card .status-line{grid-area:1/2;margin:0}
#workspace .output-card .mini-actions{border-top:1px solid #edf1f2;padding-top:14px}
#workspace .output-card .mini-actions button{font-size:13px;padding:7px 10px}
#workspace .page-intro p{margin:5px 0 0}
.source-tile{padding:18px}
[data-source-cards]{display:grid;gap:14px}
.source-top{flex-wrap:nowrap;gap:12px}
.source-title{flex:1;min-width:0;overflow-wrap:anywhere}
.source-title h3{font-size:17px;margin:0;line-height:1.4}
.source-title small,.source-stats small,.task-summary small{display:block;color:var(--sw-muted);font-size:13px}
.source-grip{letter-spacing:-5px;cursor:grab;padding:10px 7px 10px 0;color:#6d898e;font-size:19px;line-height:1}
.source-symbol{display:grid;place-items:center;border-radius:12px;background:var(--tint);color:var(--sw-focus);width:40px;height:40px;flex:none}
#workspace .source-symbol svg{width:21px;height:21px}
.source-stats{display:grid;gap:8px;margin-top:14px}
.source-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;background:#f4f8f8;border-radius:10px;padding:12px 4px}
.source-metrics>div{text-align:center;display:grid;gap:2px;align-content:center}
.source-metrics>div+div{border-left:1px solid #dbe5e6}
.source-metrics strong{font-size:18px;line-height:1.3;font-variant-numeric:tabular-nums}
.source-usage{justify-content:space-between;gap:6px;font-size:13px}
.source-usage progress{flex-basis:100%;width:100%;height:7px;border:none;border-radius:8px;overflow:hidden;appearance:none;background:#e5eeed;accent-color:var(--sw-focus)}
.source-usage progress::-webkit-progress-bar{background:#e5eeed}
.source-usage progress::-webkit-progress-value{background:var(--sw-focus);border-radius:8px}
.source-usage progress::-moz-progress-bar{background:var(--sw-focus);border-radius:8px}
#workspace .source-actions{margin-top:14px}
#workspace .move-source{margin-left:auto}
#workspace .move-source button{min-height:34px;padding:6px 10px}
#workspace .source-tile .inline-panel>.mini-actions button,#workspace button.danger{color:#ad392c;border-color:#ebceca}
@media(min-width:1050px){
  .source-tile{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,42%);gap:0 22px;align-items:center}
  .source-stats{grid-area:1/2/3/3;margin:0}
  .source-tile>div:last-child{grid-column:1/-1}
  .source-top{align-self:end}
  #workspace .source-actions{grid-area:2/1;align-self:start}
}
#workspace .node-row{border:1px solid var(--sw-border);border-radius:12px;margin:12px 0 0;padding:16px;box-shadow:none}
#workspace .node-row:has(.node-pick:checked){background:#f4fbfa;border-color:#7cbdb3}
.node-row .node-pick{width:17px;height:17px;margin:4px 9px 0 0;float:left}
#workspace .node-row h3{margin:0 0 4px;font-size:16px;color:#162f37}
#workspace .node-row p{line-height:1.6;font-size:13px;margin:7px 0;overflow-wrap:anywhere;color:var(--sw-muted)}
#workspace .node-row .badge{font-size:12px;margin:5px 6px 0 0;border-radius:6px;padding:4px 8px;color:#355f64;background:#eff5f5}
#workspace .node-row .duplicate-badge{background:#fff3d9;color:#775014}
#workspace .node-list>.notice{background:transparent;border:none;padding:0;font-size:13px;margin:10px 0;color:var(--sw-muted)}
#workspace .filter-bar{padding:16px 0 0;margin:16px 0;border-top:1px solid var(--sw-border)}
#workspace .filter-bar button{min-height:42px}
#workspace .filter-bar label{font-size:13px}
.node-options,.node-options label{margin:10px 0}
.task-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px;margin:16px 0}
.task-summary>div{display:grid;grid-template-columns:1fr auto;align-content:start;gap:6px;padding:14px;background:#f3f8f8;border-radius:12px}
.task-summary b{font-size:13px;color:#00796d}
.task-summary small{grid-column:1/-1}
.task-summary b.manual-only{color:var(--sw-muted)}
.task-summary small.task-error{color:#a53d36}
#workspace .task-settings label[hidden]{display:none}
#workspace #operations-view article>button{margin:4px 9px 4px 0}
.backup-files{display:grid;gap:8px;overflow-wrap:anywhere}
.backup-files a{font-size:14px;padding:10px 0;border-top:1px solid var(--sw-border);color:var(--sw-focus)}
#workspace #advanced-view textarea{font:14px/1.65 Consolas,monospace;min-height:50dvh}
#workspace fieldset{border:1px solid var(--sw-border);border-radius:11px;padding:14px}
#workspace legend{font-weight:600;color:#27494c}
#workspace .check{font-size:14px}
#workspace .check input{width:16px;height:16px;flex:none}
#workspace .notice,#import-dialog .notice{font-size:14px;border-radius:10px;line-height:1.6}
#workspace .eyebrow{color:#547177}
#workspace .output-card,.node-row,.desk-list a{transition:background .15s,border-color .15s}
#workspace .output-card:hover{border-color:#b3cac7}
#workspace a:not([data-icon]):not(.wordmark):not(.desk-list a):not(.desk-tools a){color:var(--sw-focus)}
@media(max-width:700px){
 #workspace .workspace-content{padding:0 14px 36px}
 #workspace .workspace-toolbar{margin:0 -14px 16px;padding:9px 14px;align-items:center}
 #workspace .workspace-toolbar>div:first-child{flex:1 1 132px;gap:4px}
 #workspace .workspace-toolbar #scope{font-size:12px}
 #workspace #page-title{font-size:14px}
 #workspace .workspace-toolbar .toolbar-actions{gap:8px}
 #workspace aside{border-bottom:1px solid var(--sw-border);padding:10px 14px}
 #workspace article:not(.sw-editor),#workspace .desk-title,.source-tile,#workspace .output-card{padding:16px;border-radius:14px}
 #workspace .desk-title h2{font-size:20px}
 .source-title h3{font-size:16px}
 .source-metrics small{font-size:12px}
 .source-top{gap:8px}
 .source-grip{display:none}
 .source-rank{font-size:11px}
 #workspace .move-source{gap:8px}
 #workspace .inline-panel,#workspace .node-row{padding:12px}
 #workspace .node-row .mini-actions button,#workspace .source-actions button{padding:7px 9px}
 #workspace .node-row .mini-actions,.source-actions{gap:8px}
 #workspace .desk-list a{padding:12px}
 #workspace .desk-grid{gap:16px}
 #workspace .desk-title .desk-tools{gap:8px}
 .page-intro>div{flex:1;min-width:0}
 .page-intro h2,.list-summary strong{font-size:18px}
 .page-intro p.hint{font-size:12px}
}
@media(max-width:380px){
  #workspace .workspace-content{padding-inline:10px}
  #workspace .workspace-toolbar{margin-inline:-10px;padding-inline:10px}
  #workspace .workspace-toolbar .toolbar-actions button{font-size:12px;padding-inline:8px}
  #workspace article:not(.sw-editor),#workspace .desk-title,.source-tile,#workspace .output-card{padding:13px}
  .source-symbol{width:33px;height:33px}
  #workspace .move-source{margin-left:0}
  #workspace .desk-title .desk-tools button,#workspace .desk-tools a{font-size:13px}
}
#workspace details:is(.node-create,.node-import):not([open]){display:none}
#workspace .desk-tools label{display:flex;align-items:center;gap:8px;min-width:0;margin:0}
#workspace .desk-tools label select{min-width:0;margin:0}
@media(max-width:700px){
  #workspace .desk-title .desk-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}
  #workspace .desk-tools label{grid-row:2;grid-column:1/-1}
  #workspace .desk-tools label select{flex:1}
  #workspace .desk-tools :is(a,button){justify-content:center;padding-inline:6px}
}
#workspace #sources-view .source-tile{border:1px solid #cddfdd;border-radius:14px;background:#f8fbfb;box-shadow:none;margin:20px 0 0}
#workspace #sources-view .source-tile:has(+ .node-row){border-bottom-left-radius:0;border-bottom-right-radius:0}
#workspace #sources-view .source-tile>div:nth-child(4),.empty-group{grid-column:1/-1}
#workspace #sources-view .node-row{background:white;border-radius:0;margin:0;border-top:0;padding:14px 18px}
#workspace #sources-view .node-row.node-duplicate{background:#fffcf5}
#workspace #sources-view .node-row:has(.node-pick:checked){background:#ecf8f5}
#workspace #sources-view .node-row:not(:has(+ .node-row)){border-radius:0 0 14px 14px}
#workspace #sources-view .node-row>.mini-actions button{font-size:13px;min-height:34px;padding:6px 10px}
#workspace #sources-view .node-row>.mini-actions{gap:8px}
#workspace #sources-view .node-row h3{font-size:15px}
#workspace #sources-view form.node-metadata{display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) auto auto;gap:12px;align-items:end}
#workspace #sources-view form.node-metadata>*{margin:0;min-width:0}
#workspace #sources-view form.node-metadata input{margin-bottom:0}
@media(max-width:900px){
  #workspace #sources-view form.node-metadata{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  #workspace #sources-view form.node-metadata label{grid-column:1/-1}
}
#workspace #sources-view .node-row p{margin:3px 0}
#workspace .empty-group{margin:14px 0 0;border-top:1px dashed var(--sw-border);padding-top:12px}
#workspace #nodes-view .filter-bar{margin-bottom:0}
#workspace #nodes-view .node-create,#workspace #nodes-view .node-import{background:#f5f9f9;border-color:var(--sw-border)}
@media(min-width:1130px){
  #workspace #sources-view .node-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 16px}
  #workspace #sources-view .node-row>*{grid-column:1;min-width:0}
  #workspace #sources-view .node-row>.node-pick{grid-area:1/1;align-self:start}
  #workspace #sources-view .node-row>h3{grid-area:1/1;margin:0 0 0 27px}
  #workspace #sources-view .node-row>.mini-actions{grid-area:1/2/3/3;margin:0}
  #workspace #sources-view .node-row>.badge{justify-self:start}
  #workspace #sources-view .node-row>div:not(.mini-actions){grid-column:1/-1}
}
@media(max-width:700px){
  #workspace #sources-view .node-row{padding:12px}
  #workspace #sources-view .node-row>.mini-actions button{padding:7px 9px;min-height:38px}
  #workspace #sources-view .source-actions button{font-size:13px}
}
#workspace #nodes-view .node-tools{display:flex;gap:9px}
#workspace #nodes-view .node-tools button{margin:0}
#workspace #nodes-view .filter-bar label{min-width:0}
#workspace #nodes-view .filter-bar :is(input,select){min-width:0}
#workspace #nodes-view .node-create form>button,#workspace #nodes-view .node-import form>button,#workspace #nodes-view form.inline-panel>button{margin:12px 8px 0 0}
#workspace #sources-view .source-stats .source-usage{margin-top:4px}
#workspace #sources-view .node-row .mini-actions button.danger{color:#a1382e}
@media(max-width:700px){
  #workspace #nodes-view .node-tools{display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:8px;margin-top:10px}
  #workspace #nodes-view .node-tools button{font-size:13px;padding:7px 5px}
  #workspace #nodes-view .filter-bar{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr) auto;gap:7px;margin:12px 0 0;padding-top:12px}
  #workspace #nodes-view .filter-bar label{display:block;font-size:0}
  #workspace #nodes-view .filter-bar :is(input,select,button){font-size:13px;padding:7px;min-height:40px;height:40px;margin:0}
  #workspace #nodes-view article>h2{margin-bottom:6px}
  #workspace #nodes-view article>p.hint{display:none}
  #workspace #sources-view .source-tile{margin-top:12px}
  #workspace #sources-view .source-actions button{padding:6px 8px}
  #workspace #sources-view .node-row>.mini-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  #workspace #sources-view .node-row>.mini-actions button{font-size:13px}
  #workspace #sources-view .node-row>.mini-actions button:nth-child(3):last-child{grid-column:1/-1}
}
#workspace .node-selection,#workspace .batch-summary,#workspace .batch-buttons:not([hidden]),#workspace .node-batch form{display:flex;align-items:center;gap:9px}
#workspace .node-selection{justify-content:space-between;flex-wrap:wrap;margin:18px 2px -5px;color:var(--sw-muted)}
#workspace .node-selection label{display:flex;gap:8px;align-items:center;font-size:13px;margin:0}
#workspace .node-selection small{font-size:13px}
#workspace [data-pick-group],#workspace .node-selection input{width:17px;height:17px;margin:0;flex:none;cursor:pointer}
#workspace .group-create{grid-column:1/-1;background:#fff;margin:16px 0 0}
#workspace .source-tile:has(.group-create)>.empty-group{display:none}
#workspace .group-create h4{font-size:15px;overflow-wrap:anywhere;margin:0 0 12px}
#workspace .group-create form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:end}
#workspace .group-create form>div{grid-column:1/-1}
#workspace .group-create form>div:not(.node-options){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px}
#workspace .group-create form>label:last-of-type{grid-column:1/-1}
#workspace .group-create form label{min-width:0;margin:0;overflow-wrap:anywhere}
#workspace .group-create form :is(input,select,textarea):not([type=checkbox]){display:block;width:100%;min-width:0;margin:5px 0 0}
#workspace .group-create form>button{margin:0;min-height:40px}
#workspace .group-create form .node-options{margin:0}
#workspace .node-batch:not([hidden]){
 position:fixed;z-index:18;inset-inline:calc(clamp(196px,19vw,240px) + 12px) 12px;bottom:calc(14px + env(safe-area-inset-bottom,0px));
 width:fit-content;max-width:calc(100vw - clamp(196px,19vw,240px) - 24px);margin-inline:auto;
 display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px 18px;
 padding:12px 16px;background:#fff;border:1px solid #b6d7d1;border-radius:16px;box-shadow:0 6px 30px #113d4430,0 1px 3px #113d441a
}
#workspace .node-batch .batch-summary{justify-content:space-between;gap:12px}
#workspace .node-batch strong{font-size:14px;color:#006c60}
#workspace .node-batch .batch-summary button{border:none;color:#536c74;background:transparent;padding-inline:4px}
#workspace .node-batch button{margin:0;min-height:36px;font-size:13px;padding:7px 12px}
#workspace .node-batch .batch-restriction{flex-basis:100%;text-align:center;color:#765722}
#workspace .node-batch form{align-items:flex-end;margin:0;min-width:0}
#workspace .node-batch label{margin:0;font-size:13px;min-width:0}
#workspace .node-batch form input{min-width:0;display:block;width:100%;margin:4px 0 0}
#workspace #nodes-view:has(.node-batch:not([hidden])){padding-bottom:190px}
#workspace #nodes-view:has(.node-batch:not([hidden])) .node-row{scroll-margin-bottom:160px}
@media(max-width:970px){
  #workspace .node-batch .batch-summary{width:100%}
  #workspace .node-batch:not([hidden]){gap:6px;padding:10px 14px}
}
@media(max-width:700px){
  #workspace .node-batch:not([hidden]){inset-inline:10px;max-width:none;width:auto;padding:8px 10px 12px;bottom:calc(10px + env(safe-area-inset-bottom,0px))}
  #workspace .node-batch .batch-buttons:not([hidden]){width:100%;display:grid;grid-template-columns:1fr 1fr 1.25fr 1.25fr 1fr;gap:8px}
  #workspace .node-batch .batch-buttons button{padding:7px 1px;min-height:40px}
  #workspace .node-batch form{display:grid;width:100%;grid-template-columns:1fr 1fr;gap:8px}
  #workspace .node-batch form label{grid-column:1/-1}
  #workspace .node-selection small{font-size:12px}
}
@media(max-width:480px){
  #workspace .group-create form>label{grid-column:1/-1}
  #workspace #nodes-view .node-tools button{padding-inline:2px}
}
@media(prefers-reduced-motion:reduce){#workspace .output-card,.node-row,.desk-list a{transition:none}}
`;
