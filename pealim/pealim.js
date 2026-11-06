// 'reg', 'past', 'future', or 'passive'
var VERB_PATTERN = "reg";
// ' /' for Android or ',' for iPhone
var DELIMETER = " /";

// MINIFY STARTING FROM HERE!
const noun_ids = ["s", "p", "sc", "pc"];
const verb_ids = [
	"INF-L", "AP-ms", "AP-fs", "AP-mp",
	"PERF-1s", "PERF-1p", "PERF-2ms", "PERF-2fs", "PERF-2mp",
	"PERF-3ms", "PERF-3fs", "PERF-3p",
	"IMPF-1s", "IMPF-1p", "IMPF-2ms", "IMPF-2fs", "IMPF-2mp",
	"IMPF-3ms", "IMPF-3fs", "IMPF-3mp",
	"passive-AP-ms", "passive-AP-fs", "passive-AP-mp",
	"passive-PERF-1s", "passive-PERF-3ms", "passive-PERF-3fs",
	"passive-IMPF-1s", "passive-IMPF-2ms", "passive-IMPF-3mp"
	];
const adj_ids = ["ms-a", "fs-a", "mp-a", "fp-a"];
const data_w = {};
const data_tr = {};
const data_wr = {};
var pronouns = ["הוא ", "היא ", "הם "];

function myTr(text) {
  return text.replaceAll("е", "э").replaceAll("х", "кх").replaceAll("я", "йа").replaceAll("ю", "йу");
}

function stripNiqqud(text) {
	var chars = Array.from(text).filter(c => {
        var code = c.charCodeAt(0);
        return (1488 <= code && code <= 1514) || (code <= 1000 && code !== 59 && code !== 34) || code === 1470 || (9312 <= code && code <= 9331);
    });
    var new_text = chars.join("");
	return new_text;
}

// Identifying Part of Speech (POS)
function containsString(paragraphs, string) {
	return Array.from(paragraphs).some(
		paragraph => paragraph.textContent.includes(string)
	);
}

function definePOS() {
	const pars = document.querySelectorAll('div.container p');

	if (containsString(pars, "Глагол")) {
		var POS = "verb";
	} else if (containsString(pars, "Существительное")) {
		var POS = "noun";
	} else if (containsString(pars, "Прилагательное")) {
		var POS = "adjective";
	}
	console.log(`POS detected: ${POS}`);
	return POS;
}

function findRoot() {
	const pars = document.querySelectorAll('div.container p');
	var root = undefined;

	for (const par of pars) {
		if (par.textContent.includes("Корень")) {
			root = par.querySelector("a")?.textContent.replaceAll(" ", "") || undefined;
			break;
		}
	}
	console.log(`Root: ${root}`);
	return root;
}

// Function for populating 3 data variable
function parseIDs(ids) {
	for (const id of ids) {
	    const parent = document.querySelector(`td.conj-td div#${id}`);
	    
	    if (parent) {
	        data_w[id] = parent.querySelector("span.menukad").textContent.trim();
	        const chaser = parent.querySelector("span.chaser");
	        if (chaser) {
	        	var written = chaser.textContent.replace(" ~ ", "");
	        } else {
	        	var written = stripNiqqud(data_w[id]);
	        }
	        data_wr[id] = written;
	        let trans_html = parent.querySelector("div.transcription").innerHTML;
	    	data_tr[id] = myTr(trans_html.replace(/<b>(.*?)<\/b>/g, '$1´'));

	    	console.log(`Data populated: ${data_w[id]} (${id})`);
	    }
	}
}

// Pattern for nouns
function patternNoun({ s, p, sc, pc }) {
	if (s) {
		return `${s}${p ? ` (${p})` : ''}${sc ? (pc ? `, ${sc} (${pc})` : `, ${sc}`) : ''}`;
	} else if (p) {
		return `${p}${pc ? `, ${pc}` : ''}`;
	}
}

// Pattern for adjectives
function patternAdj(objects) {
    return `${objects['ms-a']}${DELIMETER} ${objects['fs-a']}${DELIMETER} ${objects['mp-a']}`;
}

// Pattern for verbs
function patternVerb(objects, sep="", pron=false) {
	var pronLocal = pron ? pronouns : ["", "", ""];

	if (typeof VERB_PATTERN !== 'undefined' && VERB_PATTERN === "past") {
		// Grammar version: Past tense
		return `${objects['PERF-1s']}${DELIMETER} ${objects['PERF-1p']}${sep}<br/>${objects['PERF-2ms']}, ${objects['PERF-2fs']}${DELIMETER} ${objects['PERF-2mp']}${sep}<br/>${pronLocal[0]}${objects['PERF-3ms']}, ${pronLocal[1]}${objects['PERF-3fs']}${DELIMETER} ${pronLocal[2]}${objects['PERF-3p']}${sep}<br/>${objects['INF-L']}`
	} else if (typeof VERB_PATTERN !== 'undefined' && VERB_PATTERN === "future") {
		// Grammar version: Future tense
		return `${objects['IMPF-1s']}${DELIMETER} ${objects['IMPF-1p']}${sep}<br/>${objects['IMPF-2ms']}, ${objects['IMPF-2fs']}${DELIMETER} ${objects['IMPF-2mp']}${sep}<br/>${pronLocal[0]}${objects['IMPF-3ms']}, ${pronLocal[1]}${objects['IMPF-3fs']}${DELIMETER} ${pronLocal[2]}${objects['IMPF-3mp']}${sep}<br/>${objects['INF-L']}`
	} else if (typeof VERB_PATTERN !== 'undefined' && VERB_PATTERN === "passive") {
		// Passive voice version
		return `${objects['passive-AP-ms']}${DELIMETER} ${objects['passive-AP-fs']}${DELIMETER} ${objects['passive-AP-mp']}${sep}<br/>${objects['passive-PERF-1s']}${DELIMETER} ${pronLocal[0]}${objects['passive-PERF-3ms']}${DELIMETER} ${pronLocal[1]}${objects['passive-PERF-3fs']}${sep}<br/>${objects['passive-IMPF-1s']}${DELIMETER} ${pronLocal[1]}${objects['passive-IMPF-2ms']}${DELIMETER} ${pronLocal[2]}${objects['passive-IMPF-3mp']}`;
	} else {
		// Regular version
		return `${objects['AP-ms']}${DELIMETER} ${objects['AP-fs']}${DELIMETER} ${objects['AP-mp']}${DELIMETER} ${objects['INF-L']}${sep}<br/>${objects['PERF-1s']}${DELIMETER} ${pronLocal[0]}${objects['PERF-3ms']}${DELIMETER} ${pronLocal[1]}${objects['PERF-3fs']}${sep}<br/>${objects['IMPF-1s']}${DELIMETER} ${objects['IMPF-1p']}${DELIMETER} ${pronLocal[1]}${objects['IMPF-2ms']}${DELIMETER} ${pronLocal[2]}${objects['IMPF-3mp']}`;
	}
}

// Main function
function pealim() {
	var pos = definePOS();
	var root = findRoot();
	const pars = [];
	const texts = {};

	if (pos === "noun") {
		// NOUNS
		parseIDs(noun_ids);

		if ('sc' in data_w && data_tr['s'] == data_tr['sc'].replace("-", "")) {
			if (data_w['s'] === data_w['sc'].replace("־", "")) {
				[data_w, data_tr, data_wr].forEach(el => el["sc"] = "~");
			} else {
				data_tr['sc'] = "~";
			}
		}
		
		if ('pc' in data_w && data_tr['p'] == data_tr['pc'].replace("-", "")) {
			if (data_w['p'] === data_w['pc'].replace("־", "")) {
				[data_w, data_tr, data_wr].forEach(el => el["pc"] = "~");
			} else {
				data_tr['pc'] = "~";
			}
		}

		var text_w = patternNoun(data_w);
		var text_tr = patternNoun(data_tr);
		var text_wr = patternNoun(data_wr);
	} else if (pos === "adjective") {
		// ADJECTIVES
		parseIDs(adj_ids);

		var text_w = patternAdj(data_w);
		var text_tr = patternAdj(data_tr);
		var text_wr = patternAdj(data_wr); 
	} else if (pos === "verb") {
		// VERBS
		parseIDs(verb_ids);

		var text_w = patternVerb(data_w, ";", true);
		var text_tr = patternVerb(data_tr);
		var text_wr = patternVerb(data_wr, "", true);
	}

	console.log(`Text extracted: ${text_w}`);

	texts["Niqqud"] = text_w;
	texts["Transcription"] = text_tr;

	// Writing result into the DOM
	const target = document.querySelector("table.conjugation-table");
	const par_w = document.createElement('p');
	par_w.dir = "rtl";
	par_w.style.textAlign = "left";
	par_w.innerHTML = text_w;

	const par_tr = document.createElement('p');
	par_tr.innerHTML = text_tr;

	if (stripNiqqud(text_w) !== text_wr.replaceAll(";", "")) {
		const par_wr = document.createElement('p');
		par_wr.dir = "rtl";
		par_wr.style.textAlign = "left";
		par_wr.innerHTML = text_wr;

		pars.push(par_wr, par_w, par_tr);
		texts["Word"] = text_wr;
	} else {
		pars.push(par_w, par_tr);
	}

	if (root) {
		const par_r = document.createElement('p');
		par_r.innerHTML = root;
		pars.push(par_r);
		texts["Root"] = root;
	}

	target.before(...pars);
	window.dispatchEvent(new CustomEvent("pealim-copy", {
		detail: JSON.stringify(texts)
	}));
}

// Delay Pealim function by 2 seconds
setTimeout(pealim, 2000);
