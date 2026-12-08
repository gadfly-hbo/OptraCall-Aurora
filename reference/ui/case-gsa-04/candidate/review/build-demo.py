from pathlib import Path
import ast,re,hashlib,json
root=Path(__file__).resolve().parents[1];src=root/'source';lists={}
for node in ast.parse((src/'build.py').read_text()).body:
 if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name) and node.targets[0].id in ('css_files','js_files'):lists[node.targets[0].id]=ast.literal_eval(node.value)
css='\n'.join((src/n).read_text() for n in lists['css_files']+['case-gsa.css','star-map.css','layout-controls.css'])
js='\n'.join((src/n).read_text() for n in [n for n in lists['js_files'] if n!='app.js']+['ct-model.js','app.js','ct-goals.js','ct-case-task.js','star-map.js','layout-controls.js']).replace('</script','<\\/script')
html=(src/'index.html').read_text();html=re.sub(r'<style>.*?</style>',lambda m:'<style>'+css+'</style>',html,flags=re.S);html=re.sub(r'<script>.*?</script>',lambda m:'<script>'+js+'</script>',html,flags=re.S);html=re.sub(r'<title>.*?</title>','<title>OptraCall Aurora · 侧栏与星图全屏 候选04</title>',html)
out=root/'OptraCall-Aurora-侧栏与星图全屏-候选04.html';out.write_text(html);print(json.dumps({'html':str(out),'bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest()},ensure_ascii=False))
