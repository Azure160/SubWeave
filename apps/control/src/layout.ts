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
#workspace{gap:0}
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
`;
