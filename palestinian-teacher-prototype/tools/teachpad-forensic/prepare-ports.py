#!/usr/bin/env python3
"""Stage literal SourceNode trees and text-binding inventory; never replace live app code."""
import argparse, copy, hashlib, json, shutil
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

VOID={'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}
class Parser(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True);self.root={'tag':'root','props':{},'children':[]};self.stack=[self.root]
 def handle_starttag(self,tag,attrs):
  node={'tag':tag,'props':dict(attrs),'children':[]};self.stack[-1]['children'].append(node)
  if tag not in VOID:self.stack.append(node)
 def handle_startendtag(self,tag,attrs):
  self.handle_starttag(tag,attrs);self.handle_endtag(tag)
 def handle_endtag(self,tag):
  for i in range(len(self.stack)-1,0,-1):
   if self.stack[i]['tag']==tag:self.stack=self.stack[:i];break
 def handle_data(self,value):self.stack[-1]['children'].append(value)
def find(node,predicate):
 if isinstance(node,str):return None
 if predicate(node):return node
 for child in node['children']:
  found=find(child,predicate)
  if found is not None:return found
def strings(node):
 if isinstance(node,str):
  if node.strip():yield node
 else:
  for child in node['children']:yield from strings(child)
def disable(node):
 if isinstance(node,str):return node
 if node['tag'] in {'script','iframe','noscript'}:return None
 node=copy.deepcopy(node);node['children']=[value for child in node['children'] if (value:=disable(child)) is not None]
 # Explicit adapters must wire every action to our app before production use.
 for key in list(node['props']):
  if key.startswith('on'):del node['props'][key]
 if node['tag'] in {'a','button','form','input','select','textarea'}:node['requiresApplicationBinding']=True
 return node

parser=argparse.ArgumentParser();parser.add_argument('--source',required=True);parser.add_argument('--output',required=True);args=parser.parse_args()
source=Path(args.source).resolve();output=Path(args.output).resolve();repo=Path(__file__).resolve().parents[2]
allowed=(repo/'reference/teachpad/port-candidates').resolve()
if output!=allowed and allowed not in output.parents:raise SystemExit('Output must stay in the private port-candidates directory; production writes are excluded.')
locks=json.loads((repo/'reference/teachpad/app-port/landing-lock.json').read_text())
for name,digest in locks.items():
 if hashlib.sha256((repo/name).read_bytes()).hexdigest()!=digest:raise SystemExit(f'Landing lock changed: {name}')
run=json.loads((source/'run.json').read_text());report=[]
if run.get('target')!='source' or urlparse(run.get('base','')).hostname not in {'teachpad.in','www.teachpad.in'}:raise SystemExit('Only a verified TeachPad SOURCE run can be used as a port reference; local captures are comparison candidates.')
for item in run['results']:
 if item['status']!='CAPTURED':continue
 folder=source/item['directory'];document=Parser();document.feed((folder/'page.html').read_text())
 main=find(document.root,lambda n:n['tag']=='main')
 if main is None:report.append({'id':item['id'],'status':'NO_MAIN'});continue
 dest=output/item['id']/str(item['width'])/item['theme'];dest.mkdir(parents=True,exist_ok=True)
 tree=disable(main);(dest/'source-tree.json').write_text(json.dumps(tree,ensure_ascii=False,indent=2))
 (dest/'copy-bindings.json').write_text(json.dumps([{'source':s,'arabic':None,'dataBinding':None} for s in dict.fromkeys(strings(tree))],ensure_ascii=False,indent=2))
 for name in ['stylesheets','assets']:
  if (folder/name).exists():shutil.copytree(folder/name,dest/name,dirs_exist_ok=True)
 for name in ['viewport.png','full-page.png','metadata.json','assets.json','sha256.json']:
  if (folder/name).exists():shutil.copy2(folder/name,dest/name)
 report.append({'id':item['id'],'width':item['width'],'theme':item['theme'],'status':'STAGED_REQUIRES_BINDINGS','source':str(folder),'candidate':str(dest),'sha256':hashlib.sha256((folder/'page.html').read_bytes()).hexdigest()})
output.mkdir(parents=True,exist_ok=True);(output/'port-manifest.json').write_text(json.dumps({'schemaVersion':1,'sourceRun':str(source),'landingUnchanged':True,'productionCodeChanged':False,'candidates':report,'requiredBeforeApplication':['Arabic text and own data bindings','Action mapping to existing canonical routes','No original payment/provider calls','Same-theme responsive comparison','Application contract tests']},ensure_ascii=False,indent=2))
print(f'Staged {len(report)} literal trees: {output}')
