/*
Serves the built PR Maker on this machine only, for a real submission by hand.
Usage: node test-instance/serve.js     stop it with Ctrl+C
*/
"use strict";

const fs = require("fs"),
	path = require("path"),
	http = require("http"),
	OUT = process.env.OUT || "E:/tmp/LLMs/edit.tiddlywiki.com/test-instance",
	FILE = path.join(OUT,"output/index.html"),
	PORT = process.env.PORT || 8790;

http.createServer((req,res) => {
	if(req.url.split("?")[0] !== "/") {
		res.writeHead(404);
		res.end();
		return;
	}
	// build.sh removes the file until the new build is done
	if(!fs.existsSync(FILE)) {
		res.writeHead(503,{"Content-Type": "text/plain"});
		res.end("No build found. Wait for test-instance/build.sh to finish, then reload.");
		return;
	}
	res.writeHead(200,{"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"});
	res.end(fs.readFileSync(FILE));
}).listen(PORT,"127.0.0.1",() => console.log("PR Maker: http://127.0.0.1:" + PORT + "/"));
