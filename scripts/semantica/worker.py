"""One bounded request. Only the Host maps opaque keys to readable business records."""
import contextlib
import hashlib
import importlib.metadata
import json
import sys
import tempfile
import unicodedata
from pathlib import Path

import networkx as nx
from rdflib import Graph, Namespace, RDF

with contextlib.redirect_stdout(sys.stderr):
    from semantica.context.context_graph import ContextGraph
    from semantica.kg.graph_builder import GraphBuilder
    from semantica.kg.path_finder import PathFinder
    from semantica.ontology.engine import OntologyEngine

NS = Namespace('urn:aurora:semantic:')
SHAPES = """
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix a: <urn:aurora:semantic:> .
a:TermShape a sh:NodeShape ; sh:targetClass a:Term ;
 sh:property [ sh:path a:describes ; sh:class a:Knowledge ; sh:minCount 1 ; sh:maxCount 1 ] .
a:ObjectShape a sh:NodeShape ; sh:targetClass a:DeclaredObject ;
 sh:property [ sh:path a:declared_in ; sh:class a:Knowledge ; sh:minCount 1 ; sh:maxCount 1 ] .
a:StatementShape a sh:NodeShape ; sh:targetClass a:Statement ;
 sh:property [ sh:path a:subject ; sh:class a:DeclaredObject ; sh:minCount 1 ; sh:maxCount 1 ] ;
 sh:property [ sh:path a:object ; sh:class a:DeclaredObject ; sh:minCount 1 ; sh:maxCount 1 ] .
a:SourceShape a sh:NodeShape ; sh:targetClass a:Knowledge ;
 sh:property [ sh:path a:cites ; sh:class a:Knowledge ] .
"""

def validate(nodes, edges):
    data = Graph()
    for node in nodes:
        data.add((NS[node['id']], RDF.type, NS[node['type']]))
    for e in edges:
        data.add((NS[e['source']], NS[e['type']], NS[e['target']]))
    if not OntologyEngine(base_uri=str(NS)).validate_graph(data, shacl=SHAPES, explain=False).conforms:
        raise ValueError('shape')

def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()

def normalize(text):
    return unicodedata.normalize('NFKC', text).casefold().strip()

def project(rows):
    # A term is scoped to one immutable version. Sharing a label never unifies two concepts.
    nodes, edges, terms = [], [], {}
    keys = {r['key'] for r in rows}
    for r in rows:
        key = r['key']
        nodes.append({'id':key,'type':'Knowledge'})
        for field,values in r['fields'].items():
            for value in values:
                word = normalize(value)
                if not word:
                    continue
                tid = digest(key+'\0'+field+'\0'+word)
                if tid in terms:
                    continue
                terms[tid] = (key,field,word,value)
                nodes.append({'id':tid,'type':'Term'})
                edges.append({'id':digest(tid+key),'source':tid,'target':key,'type':'describes'})
        claims=r.get('graph')
        if claims:
            for oid in claims['objects']:
                nodes.append({'id':oid,'type':'DeclaredObject'})
                edges.append({'id':digest(oid+key),'source':oid,'target':key,'type':'declared_in'})
            for st in claims['edges']:
                # Separate statement identity preserves parallel and contradictory claims.
                sid=digest(st['id']+'\0'+st['predicate']+'\0'+st['kind'])
                nodes.append({'id':sid,'type':'Statement'})
                for role in ('subject','object'):
                    edges.append({'id':digest(sid+role),'source':sid,'target':st[role],'type':role})
        for target in sorted(set(r['sources']) & keys):
            edges.append({'id':digest(key+target),'source':key,'target':target,'type':'cites'})
        if len(edges)>4096 or len(nodes)>4096:
            raise OverflowError()
    return nodes,edges,terms

def graph():
    return ContextGraph(advanced_analytics=False,node_embeddings=False,
                        extract_entities=False,extract_relationships=False)

def verify(g,nodes,edges):
    expected={(n['id'],n['type']) for n in nodes}
    actual=g.find_nodes()
    def links(items):
        return {(e['id'],e['source'],e['target'],e['type']) for e in items}
    found=g.find_edges()
    if len(actual)!=len(nodes) or len(found)!=len(edges) or expected!={(n['id'],n['type']) for n in actual} or links(edges)!=links(found):
        raise ValueError('native projection mismatch')

def reopen(path,nodes,edges,snapshot):
    if snapshot is None:
        validate(nodes,edges)
        built=GraphBuilder(merge_entities=False,resolve_conflicts=False).build(
            {'entities':nodes,'relationships':edges},extract=False,extract_relations=False,extract_triplets=False)
        g=graph()
        g.add_nodes(built['entities'])
        g.add_edges(built['relationships'])
        verify(g,nodes,edges)
        g.save_to_file(path)
    else:
        path.write_text(snapshot,encoding='utf8')
    loaded=graph()
    loaded.load_from_file(path)
    verify(loaded,nodes,edges)
    return loaded

def matches(g,terms,request):
    if not request['q']:
        return []
    allowed=set(request['allowed'])
    directed=nx.DiGraph()
    directed.add_nodes_from(allowed)
    for e in g.find_edges():
        if e['target'] in allowed and (e['source'] in allowed or e['source'] in terms):
            directed.add_edge(e['source'],e['target'])
    query=normalize(request['q'])
    finder=PathFinder()
    results={}
    for tid,(key,field,word,value) in terms.items():
        if key not in allowed or key in results or not (query in word or (len(word)>=2 and word in query)):
            continue
        if finder.find_shortest_path(directed,tid,key)!=[tid,key]:
            raise ValueError('incomplete path')
        results[key]={'key':key,'basis':field,'term':value}
    for key in list(results):
        for target in directed.successors(key):
            if target not in results and finder.find_shortest_path(directed,key,target)==[key,target]:
                results[target]={'key':target,'basis':'source','from':key}
    return [results[key] for key in request['allowed'] if key in results]

def run(request):
    if sys.version_info[:3]!=(3,12,14) or sys.prefix==sys.base_prefix or importlib.metadata.version('semantica')!='0.7.0':
        raise RuntimeError('runtime')
    nodes,edges,terms=project(request['rows'])
    with tempfile.TemporaryDirectory() as directory:
        path=Path(directory)/'native.json'
        loaded=reopen(path,nodes,edges,request['snapshot'])
        if request.get('release') is True:
            # Only materialize verified native edges. Do not ship the workspace graph.
            return {'version':'0.7.0','edges':[
                {'term':terms[e['source']][3],'node':e['source'],'publication':e['target']}
                for e in loaded.find_edges() if e['type']=='describes']}
        return {'version':'0.7.0','matches':matches(loaded,terms,request),
                'snapshot':path.read_text(encoding='utf8') if request['snapshot'] is None else None}

if __name__=='__main__':
    with contextlib.redirect_stdout(sys.stderr):
        try:
            value=run(json.load(sys.stdin))
        except OverflowError:
            value={'error':'limit'}
    print(json.dumps(value,ensure_ascii=False,separators=(',',':')))
