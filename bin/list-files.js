/*
Writes two tiddlers for the github-pr-assistant plugin: files.tid with the repo path of every tw5.com tiddler file,
and folders.tid with every folder of these paths under its lower-cased name.
Usage: node bin/list-files.js <TiddlyWiki5 folder> <output folder>
*/
"use strict";

const fs = require("fs"),
	path = require("path"),
	root = path.resolve(process.argv[2]),
	$tw = require(path.join(root,"boot/boot.js")).TiddlyWiki(),
	files = {},
	folders = {};
$tw.boot.argv = [path.join(root,"editions/tw5.com")];
$tw.boot.boot();
for(const title of Object.keys($tw.boot.files).sort()) {
	files[title] = path.relative(root,$tw.boot.files[title].filepath).split(path.sep).join("/");
}
for(const file of Object.values(files)) {
	for(let folder = path.posix.dirname(file); folder !== "."; folder = path.posix.dirname(folder)) {
		folders[folder.toLowerCase()] = folder;
	}
}
for(const [name,data] of Object.entries({files,folders})) {
	fs.writeFileSync(path.join(process.argv[3],name + ".tid"),"title: $:/config/github-pr-assistant/" + name + "\ntype: application/json\n\n" + JSON.stringify(data));
}
console.log("Listed " + Object.keys(files).length + " files and " + Object.keys(folders).length + " folders");
