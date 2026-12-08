"""Build the offline, single-file UI demo. No dependencies or network access."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
css_files = ["demo.css", "cases.css", "tasks.css", "assets.css", "w-search.css", "w-inbox.css", "w-help.css", "home.css", "c.css", "p.css", "t.css", "b.css", "e.css", "a.css", "s.css", "g.css", "k.css", "o.css", "optrapulse.css", "mail.css"]
js_files = ["base.js", "global-state.js", "views-cases.js", "views-tasks.js", "views-assets.js", "w-search.js", "w-inbox.js", "w-help.js", "home-model.js", "c-model.js", "c-records.js", "c-relations.js", "c-views.js", "p-model.js", "p-records.js", "p-task-seams.js", "p-views.js", "t-model.js", "t-records.js", "t-views.js", "b-model.js", "b-assets.js", "b-records.js", "b-views.js", "b-seams.js", "e-model.js", "e-outgoing.js", "e-delivery.js", "e-views.js", "e-seams.js", "a-model.js", "a-context.js", "a-actions.js", "a-views.js", "a-seams.js", "s-model.js", "s-records.js", "s-views.js", "s-assistant.js", "s-seams.js", "g-model.js", "g-records.js", "g-views.js", "g-inputs.js", "g-assistant.js", "g-seams.js", "k-model.js", "k-records.js", "k-cloud.js", "k-views.js", "k-assistant.js", "k-seams.js", "o-model.js", "o-data.js", "o-views.js", "o-seams.js", "views-home.js", "views-mail.js", "i18n.js", "app.js"]
css = "\n".join((ROOT / name).read_text() for name in css_files)
javascript = "\n".join((ROOT / name).read_text() for name in js_files).replace("</script", "<\\/script")
html = f'''<!doctype html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="description" content="Optracall 业务管理与知识中枢交互原型。全部为示例数据，无真实外部调用。">
<title>任务信箱 · OptraCall Aurora</title>
<style>{css}</style>
</head>
<body>
<div id="app"></div>
<div id="toast-region" class="toast-region" aria-live="polite"></div>
<noscript>请启用 JavaScript 以体验这个离线交互原型。</noscript>
<script>{javascript}</script>
</body>
</html>
'''
(ROOT / "index.html").write_text(html)
print(f"Built {ROOT / 'index.html'} ({len(html.encode('utf-8')):,} bytes)")
