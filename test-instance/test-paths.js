/*
Edits tiddlers in the built PR Maker, submits the real form and checks which files the pull request would change.
Every request to another server is intercepted, nothing reaches GitHub.
Usage: node test-instance/test-paths.js [--show]     --show opens a visible Edge window and slows down
*/
"use strict";

const fs = require("fs"),
	path = require("path"),
	http = require("http"),
	TW = process.env.TW || "E:/git/tiddly/tiddlywiki/TiddlyWiki5",
	OUT = process.env.OUT || "E:/tmp/LLMs/edit.tiddlywiki.com/test-instance",
	{chromium} = require(path.join(TW,"node_modules/playwright")),
	show = process.argv.includes("--show"),
	T = "editions/tw5.com/tiddlers/",
	// More than one page of 100 files
	MANY = Array.from({length: 120},(_,index) => "Load Test " + index);

// drag: add the tiddler to the form by hand, because only change notes are tracked among the system tiddlers
// load: the files of a saved pull request, as GitHub lists them, that is loaded and submitted again
const CASES = [
	{name: "edit a tiddler", steps: [{title: "HelloThere"}],
		files: ["write " + T + "HelloThere/HelloThere.tid"]},
	{name: "edit a community card", steps: [{title: "@pmario"}],
		files: ["write community/people/PMario.tid"]},
	{name: "new tiddler tagged Howto", steps: [{title: "My New Howto", fields: {tags: "Howto"}}],
		files: ["write " + T + "howtos/My New Howto.tid"]},
	{name: "two new community cards", steps: [{title: "@new1", fields: {tags: "Community/Person"}},{title: "@new2", fields: {tags: "Community/Person"}}],
		files: ["write community/people/@new1.tid","write community/people/@new2.tid"]},
	{name: "new widget example", steps: [{title: "MyWidget (Examples)", fields: {tags: "[[Widget Examples]]"}}],
		files: ["write " + T + "widgets/examples/MyWidget (Examples).tid"]},
	{name: "retag so that the file moves", steps: [{title: "tv-editor-type Variable", fields: {tags: "Widgets"}}],
		files: ["write " + T + "widgets/tv-editor-type Variable.tid","delete " + T + "variables/core/tv-editor-type Variable.tid"]},
	{name: "delete a tiddler", steps: [{title: "Attribute Selectors", remove: true}],
		deletes: ["Attribute Selectors"]},
	{name: "rename a tiddler", steps: [{title: "Adopt a Better Titles Policy", fields: {tags: "Howto"}},{title: "Adopt a Titles Policy", remove: true}],
		files: ["write " + T + "howtos/Adopt a Better Titles Policy.tid"], deletes: ["Adopt a Titles Policy"]},
	{name: "rename a tiddler whose file name stays the same", steps: [{title: "What happened to the original TiddlyWiki:", fields: {tags: "HelloThere"}},{title: "What happened to the original TiddlyWiki?", remove: true}],
		files: ["write " + T + "HelloThere/What happened to the original TiddlyWiki_.tid"]},
	{name: "edit the description of a change note", steps: [{title: "$:/changenotes/5.5.0/#10063", fields: {description: "Add syntax highlighting"}}],
		files: ["write " + T + "releasenotes/5.5.0/#10063-cdruan-add-syntax-highlighting.tid","delete " + T + "releasenotes/5.5.0/#10063-cdruan-add-wikitext-syntax-highlighting-to.tid"]},
	{name: "new change note", steps: [{title: "$:/changenotes/5.5.0/#99999", fields: {tags: "$:/tags/ChangeNote", "github-contributors": "pmario", description: "Test a new note"}}],
		files: ["write " + T + "releasenotes/5.5.0/#99999-pmario-test-a-new-note.tid"]},
	{name: "delete a change note", steps: [{title: "$:/changenotes/5.5.0/#10063", remove: true}],
		deletes: ["$:/changenotes/5.5.0/#10063"]},
	{name: "delete a .jpg image", steps: [{title: "Motovun Jack.jpg", remove: true}],
		files: ["delete " + T + "images/Motovun Jack.jpg","delete " + T + "images/Motovun Jack.jpg.meta"]},
	{name: "load a submission that moves a tiddler", load: [
		{status: "added", filename: T + "howtos/tv-editor-type Variable.tid", text: "tags: Howto\ntitle: tv-editor-type Variable\n\nnew"},
		{status: "removed", filename: T + "variables/core/tv-editor-type Variable.tid", text: "tags: Variables\ntitle: tv-editor-type Variable\n\nold"}
	], files: ["write " + T + "howtos/tv-editor-type Variable.tid","delete " + T + "variables/core/tv-editor-type Variable.tid"]},
	{name: "load a submission that renames a tiddler", load: [
		{status: "renamed", filename: T + "howtos/Adopt a Better Titles Policy.tid", previous_filename: T + "howtos/Adopt a Titles Policy.tid", text: "tags: Howto\ntitle: Adopt a Better Titles Policy\n\nnew"}
	], files: ["write " + T + "howtos/Adopt a Better Titles Policy.tid","delete " + T + "howtos/Adopt a Titles Policy.tid"]},
	{name: "load a submission that deletes a tiddler", load: [
		{status: "modified", filename: T + "HelloThere/HelloThere.tid", text: "tags: Welcome\ntitle: HelloThere\n\nnew"},
		{status: "removed", filename: T + "howtos/Attribute Selectors.tid", text: "tags: Howto\ntitle: Attribute Selectors\n\nold"}
	], files: ["write " + T + "HelloThere/HelloThere.tid","delete " + T + "howtos/Attribute Selectors.tid"]},
	{name: "load a submission with change notes", load: [
		{status: "modified", filename: T + "releasenotes/5.5.0/#10002-pmario-modals-honour-the-tiddler-opening.tid", text: "description: Modals honour the tiddler opening and relink settings\ngithub-contributors: pmario\ntags: $:/tags/ChangeNote\ntitle: $:/changenotes/5.5.0/#10002\n\nnew"},
		{status: "removed", filename: T + "releasenotes/5.5.0/#10003-DesignThinkerer-fix-race-condition-in-plugin.tid", text: "tags: $:/tags/ChangeNote\ntitle: $:/changenotes/5.5.0/#10003\n\nold"}
	], files: ["write " + T + "releasenotes/5.5.0/#10002-pmario-modals-honour-the-tiddler-opening.tid","delete " + T + "releasenotes/5.5.0/#10003-DesignThinkerer-fix-race-condition-in-plugin.tid"]},
	{name: "load a submission with 120 files", load: MANY.map((title) => ({status: "added", filename: T + "howtos/" + title + ".tid", text: "tags: Howto\ntitle: " + title + "\n\nnew"})),
		files: MANY.map((title) => "write " + T + "howtos/" + title + ".tid")},
	{name: "edit a .jpg image", steps: [{title: "Motovun Jack.jpg", drag: true}], problem: "not stored as a .tid file"},
	{name: "edit an image that the build moved out of the page", steps: [{title: "Blurry Lawn.jpg"}], problem: "not stored as a .tid file"},
	{name: "edit a text that the build moved out of the page", steps: [{title: "Alice in Wonderland"}], problem: "its text is not in this wiki"},
	{name: "folder differs only in case", steps: [{title: "$:/config/navigation/foo", drag: true}], problem: "differs only in letter case"},
	{name: "new folder differs only in case", steps: [{title: "PR Maker Test", fields: {tags: "hellothere"}}], problem: "differs only in letter case"},
	{name: "new folder", steps: [{title: "PR Maker Test", fields: {tags: "[[PR Maker Test Folder]]"}}],
		files: ["write " + T + "PR Maker Test Folder/PR Maker Test.tid"]},
	{name: "edit a tiddler from a .multids file", steps: [{title: "tree-macro-example-car", drag: true}], problem: "shares the file"}
];

(async () => {
	const html = fs.readFileSync(path.join(OUT,"output/index.html")),
		server = http.createServer((req,res) => {
			res.writeHead(200,{"Content-Type": "text/html; charset=utf-8"});
			res.end(html);
		}).listen(8791,"127.0.0.1"),
		browser = await chromium.launch({channel: "msedge", headless: !show}),
		page = await browser.newPage({viewport: {width: 1000, height: 800}}),
		errors = [];
	page.on("pageerror",(e) => errors.push(e.message));
	await page.route((url) => url.hostname !== "127.0.0.1",(route) => {
		if(route.request().url() === "https://api.github.com/user") {
			return route.fulfill({json: {login: "tester"}, headers: {"access-control-allow-origin": "*"}});
		}
		return route.abort();
	});
	await page.addInitScript(() => {
		sessionStorage.setItem("gh_access_token","dummy");
		sessionStorage.setItem("gh_token_expiry",String(Date.now() + 3600000));
	});
	const run = async ({steps = [],load}) => {
		// A fresh page per case, so no case sees the edits of another
		await page.goto("http://127.0.0.1:8791/");
		await page.waitForFunction(() => window.$tw && $tw.wiki.getTiddlerData("$:/temp/state/github-auth",{}).username === "tester");
		return page.evaluate(async ({steps,load,pause}) => {
			const wait = (ms) => new Promise((resolve) => setTimeout(resolve,ms)),
				STATE = "$:/temp/contribute/contributionFormState",
				FILES = "$:/config/github-pr-assistant/files",
				wiki = $tw.wiki,
				files = [],
				listed = {};
			// Replaces the GitHub library, so the test sees the final list of files
			$tw.cprDELETEFILE = Symbol("DELETE_FILE");
			$tw.createPullRequest = () => {};
			$tw.Octokit = class {
				static plugin() {
					return this;
				}
				async request(url,{per_page = 30,page = 1} = {}) {
					if(url.endsWith("/files")) {
						return {data: load.map((file,index) => ({status: file.status, filename: file.filename, previous_filename: file.previous_filename, sha: String(index)})).slice((page - 1) * per_page,page * per_page)};
					}
					if(url.includes("/git/blobs/")) {
						return {data: {content: btoa(load[url.split("/").pop()].text)}};
					}
					return {data: {title: "Test", body: "Test", html_url: "", head: {ref: "test"}, draft: false, node_id: ""}};
				}
				async createPullRequest(options) {
					for(const [file,content] of Object.entries(options.changes[0].files)) {
						files.push((content === $tw.cprDELETEFILE ? "delete " : "write ") + file);
					}
					return {data: {number: 1, draft: false, head: {ref: options.head}, html_url: "", node_id: ""}};
				}
			};
			if(load) {
				$tw.rootWidget.dispatchEvent({type: "tm-loadpr", param: "1", paramObject: {loadState: "$:/temp/contribute/loadPR/status", prState: STATE}});
				await wait(500);
			}
			for(const s of steps) {
				const old = wiki.getTiddler(s.title);
				listed[s.title] = wiki.extractTiddlerDataItem(FILES,s.title);
				if(s.remove) {
					wiki.deleteTiddler(s.title);
				} else {
					wiki.addTiddler(new $tw.Tiddler(old || {},{title: s.title, text: (old ? old.fields.text : "") + "\nedit"},s.fields));
				}
				await wait(100);
				if(s.drag) {
					const state = wiki.getTiddler(STATE);
					wiki.addTiddler(new $tw.Tiddler({title: STATE},state,{text: ((state && state.fields.text) || "") + " " + $tw.utils.stringifyList([s.title])}));
				}
			}
			wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(STATE),{title: STATE, "pr-title": "Test", "pr-body": "Test"}));
			wiki.addTiddler({title: "$:/StoryList", list: ["Submit documentation updates"]});
			await wait(600 + pause);
			const button = [...document.querySelectorAll(".form-footer button")].find((b) => b.textContent.includes("Submit documentation update")),
				disabled = button.disabled;
			if(!disabled) {
				button.click();
				await wait(400 + pause);
			}
			return {
				files: files,
				disabled: disabled,
				listed: listed,
				problems: [...document.querySelectorAll(".pr-problem")].map((e) => e.textContent.trim()),
				likeThis: wiki.getTiddlerText("$:/config/FileSystemPaths/LikeThisButton"),
				target: wiki.getTiddlerText("$:/config/github-pr-assistant/repo/owner") + "/" + wiki.getTiddlerText("$:/config/github-pr-assistant/repo") + " " + wiki.getTiddlerText("$:/config/github-pr-assistant/repo/branch")
			};
		},{steps: steps, load: load, pause: show ? 1500 : 0});
	};
	let failed = 0, last;
	const report = (ok,name,lines) => {
		failed += ok ? 0 : 1;
		console.log((ok ? "ok    " : "FAIL  ") + name);
		lines.slice(0,5).forEach((l) => console.log("        " + l));
		if(lines.length > 5) {
			console.log("        and " + (lines.length - 5) + " more");
		}
	};
	for(const c of CASES) {
		const r = last = await run(c);
		if(c.problem) {
			report(r.disabled && r.files.length === 0 && r.problems.length === 1 && r.problems[0].includes(c.problem),c.name,r.problems.concat(r.files));
		} else {
			const expected = (c.files || []).concat((c.deletes || []).map((t) => "delete " + r.listed[t]));
			report(!r.disabled && JSON.stringify(r.files) === JSON.stringify(expected),c.name,r.files.concat(r.problems));
		}
	}
	// Each key press refreshes the form, so a slow check there makes every input slow
	await run({steps: [{title: "HelloThere"}]});
	const keyTime = await page.evaluate(async () => {
		const wiki = $tw.wiki,
			STATE = "$:/temp/contribute/contributionFormState",
			times = [];
		for(let i = 0; i < 5; i++) {
			wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(STATE),{"pr-title": "Test " + i}));
			const start = performance.now();
			await new Promise((resolve) => setTimeout(resolve,0));
			await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve,0)));
			times.push(performance.now() - start);
		}
		return Math.round(times.sort((a,b) => a - b)[2]);
	});
	report(keyTime < 150,"typing in the form is fast",[keyTime + " ms per key"]);
	report(last.likeThis === "yes",'"New tiddler like this one" is switched on',[]);
	report(last.target === "pmario/TiddlyWiki5 tw5-com-automagic-directory-structure","submissions go to the fork",[last.target]);
	report(errors.length === 0,"no page errors",errors);
	console.log(failed ? failed + " failed" : "all passed");
	await browser.close();
	server.close();
	process.exitCode = failed ? 1 : 0;
})();
