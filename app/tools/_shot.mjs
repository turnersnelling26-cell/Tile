import { chromium } from 'playwright-core'; import {pathToFileURL} from 'node:url';
const b=await chromium.launch({channel:'msedge'}).catch(()=>chromium.launch({channel:'chrome'}));const p=await b.newPage({viewport:{width:1400,height:+process.argv[4]||1000}});await p.goto(pathToFileURL(process.argv[2]).href);await p.screenshot({path:process.argv[3]});await b.close();
