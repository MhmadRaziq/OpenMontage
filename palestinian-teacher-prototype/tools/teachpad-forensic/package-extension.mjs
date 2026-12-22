import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {zipFiles} from "./extension/zip.mjs";
const directory=path.dirname(fileURLToPath(import.meta.url));
const filenames=["manifest.json","background.js","panel.html","panel.css","panel.js","sections.mjs","policy.mjs","capture.mjs","zip.mjs"];
const files={};for(const name of filenames)files[name]={base64:(await fs.readFile(path.join(directory,"extension",name))).toString("base64")};
await fs.mkdir(path.join(directory,"dist"),{recursive:true});await fs.writeFile(path.join(directory,"dist","musanid-teachpad-capture.zip"),new Uint8Array(await zipFiles(files).arrayBuffer()));
console.log(path.join(directory,"dist","musanid-teachpad-capture.zip"));
