import {analyze, EXAMPLES, MAX_INPUT, formatBrief, formatQuestions, makeDraft} from "./engine.mjs";

const get = (id) => document.getElementById(id);
const input = get("request");
const draft = get("draft");
const resultBody = get("result-body");
const sourceText = get("source-text");
const state = {model:null, checklist:[], questions:[], count:4, filter:"All", dirty:false, lastQuote:null};
const tabs = [...document.querySelectorAll('[role="tab"]')];
const actions = {
  review:"Reviewing clears your edited draft, checklist and questions.",
  clear:"Clearing removes this request and your edited draft, checklist and questions.",
};
let pendingAction = null;
let previousWorkspace = null;
const starts = [...document.querySelectorAll("[data-example-start]")];
function snapshot() {
  return {input:input.value, source:state.model?.source, draft:draft.value,
    checklist:structuredClone(state.checklist), questions:structuredClone(state.questions),
    count:state.count, filter:state.filter, dirty:state.dirty,
    tab:tabs.find(tab=>tab.getAttribute("aria-selected")==="true").id};
}
function restore(saved) {
  input.value=saved.input;
  if (saved.source) {
    showResults(analyze(saved.source));
    draft.value=saved.draft;
    Object.assign(state,{checklist:saved.checklist,questions:saved.questions,
      count:saved.count,filter:saved.filter,dirty:saved.dirty});
    renderChecklist(); renderQuestions(); renderFilters(); renderFindings();
    openTab(get(saved.tab),true);
  } else {
    showError(""); syncInput(); focusVisible(input);
  }
}
function forgetUndo() {
  previousWorkspace=null;
  get("undo").hidden=true;
}
function reversible(action, callback) {
  const saved=snapshot();
  callback();
  previousWorkspace=saved;
  get("undo").textContent=action==="clear"?"Undo clear":"Undo replacement";
  get("undo").hidden=false;
}
let toastTimer;
let announcementTimer;
let showAllFindings=false;
let copiedReview=false;
const statuses=["Confirmed","Unclear","Missing"];
const statusIcons={Confirmed:"✓",Unclear:"?",Missing:"−"};
const steps=[...document.querySelectorAll(".workspace-steps li")];

function renderProgress() {
  const reviewed=state.model && state.model.source===input.value;
  const current=reviewed ? 2 : (input.value.trim() ? 1 : 0);
  steps.forEach((step,i)=>{
    const complete=i<current || (i===2 && reviewed && copiedReview);
    if(i===current)step.setAttribute("aria-current","step");
    else step.removeAttribute("aria-current");
    step.firstElementChild.textContent=complete?"✓":String(i+1);
    step.setAttribute("aria-label",["Paste","Review","Copy"][i]+(complete?", completed":""));
  });
}

function addStatusIcon(node,status) {
  const icon=element("span","status-icon",statusIcons[status]);
  icon.setAttribute("aria-hidden","true");
  node.prepend(icon);
}

function view(type, detail={}) {
  window.dispatchEvent(new CustomEvent("briefready:view",{detail:{type,...detail}}));
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function announce(message) {
  clearTimeout(announcementTimer);
  const region=get("announcement");
  region.textContent="";
  announcementTimer=setTimeout(()=>{region.textContent=message;},25);
}

function toast(message, display=message) {
  clearTimeout(toastTimer);
  const status=get("toast");
  status.textContent=display;
  status.classList.add("visible");
  view("toast",{message,status});
  toastTimer=setTimeout(()=>status.classList.remove("visible"),2400);
  announce(message);
}

function syncInput() {
  for (const link of starts) link.querySelector(".start-label").textContent=input.value||state.model?"Open workspace":"Try a sample request";
  get("count").textContent=`${input.value.length.toLocaleString("en")} / 10,000`;
  get("reset-btn").disabled=!input.value&&!state.model;
  get("stale-notice").hidden=!state.model||input.value===state.model.source;
  renderProgress();
}

function showError(message) {
  const box=get("request-error");
  box.textContent=message;
  box.hidden=!message;
  if (message) input.setAttribute("aria-invalid","true");
  else input.removeAttribute("aria-invalid");
}

function focusVisible(node) {
  node.focus({preventScroll:true});
  const handled=!window.dispatchEvent(new CustomEvent("briefready:focus",{cancelable:true,detail:{node}}));
  if (!handled) node.scrollIntoView({block:"nearest"});
}

function openTab(control, focus=false) {
  const previous=tabs.find(tab=>tab.getAttribute("aria-selected")==="true");
  for (const tab of tabs) {
    const isActive=tab===control;
    tab.tabIndex=isActive?0:-1;
    tab.setAttribute("aria-selected",String(isActive));
    get(tab.getAttribute("aria-controls")).hidden=!isActive;
  }
  renderProgress();
  view("tab",{control,changed:previous!==control});
  if (focus) focusVisible(control);
}

function replaceWithAsk(action, callback) {
  if (!state.dirty) {
    if (action==="clear" || state.model) reversible(action,callback);
    else callback();
    return;
  }
  pendingAction=()=>reversible(action,callback);
  get("confirm-title").textContent=action==="review"?"Replace your edits?":"Clear this workspace?";
  get("confirm-message").textContent=actions[action];
  get("discard-edits").textContent=action==="review"?"Review and replace":"Clear workspace";
  get("confirm-dialog").showModal();
  get("keep-edits").focus();
}

function selectQuote(evidence, trigger) {
  const source=state.model.source;
  state.lastQuote=trigger;
  sourceText.replaceChildren(
    document.createTextNode(source.slice(0,evidence.start)),
    element("mark","",source.slice(evidence.start,evidence.end)),
    document.createTextNode(source.slice(evidence.end))
  );
  get("source-panel").open=true;
  get("back-to-finding").hidden=false;
  const mark=sourceText.querySelector("mark");
  const parent=sourceText.getBoundingClientRect();
  const target=mark.getBoundingClientRect();
  const offset=sourceText.scrollTop+target.top-parent.top;
  sourceText.scrollTop=Math.max(0,offset-23);
  get("source-title").focus({preventScroll:true});
  const visible=mark.getBoundingClientRect();
  const header=Math.max(0,document.querySelector(".site-header").getBoundingClientRect().bottom);
  if(visible.top<header+12||visible.bottom>innerHeight-12){
    window.scrollBy({top:visible.top-(header+innerHeight)/2,behavior:"instant"});
  }
  announce("The selected quote is highlighted in the original request.");
}

function renderFindings() {
  const container=get("findings");
  const toggle=get("show-findings");
  container.replaceChildren();
  const displayed=state.model.findings.filter(row=>state.filter==="All"||row.state===state.filter);
  const limit=showAllFindings ? displayed.length : 5;
  toggle.hidden=displayed.length<=5;
  toggle.setAttribute("aria-expanded",String(showAllFindings));
  toggle.textContent=showAllFindings?"Show fewer findings":`Show all ${displayed.length} findings`;
  if (!displayed.length) {
    container.append(element("p","panel-empty",`No ${state.filter.toLowerCase()} findings in this request.`));
    return;
  }
  let index=0;
  for (const status of statuses) {
    const group=element("div","finding-group");
    group.append(element("h4","finding-group-title",status));
    let count=0;
    let visible=0;
    for (const row of displayed.filter(row=>row.state===status)) {
      count++;
      const article=element("article",`finding ${status.toLowerCase()}`);
      article.hidden=index++>=limit;
      if (!article.hidden)visible++;
      const title=element("div","finding-top");
      const badge=element("span",`badge ${status.toLowerCase()}`,row.excluded?"Confirmed exclusion":status);
      addStatusIcon(badge,status);
      title.append(badge,element("h5","",row.title));
      article.append(title);
      if (row.state==="Confirmed") article.append(element("p","",row.summary));
      else if (row.question) article.append(element("p","",row.question));
      if (row.evidence.length) {
        for (const [i,span] of row.evidence.entries()) {
          const block=element("div","quote-block");
          const quote=element("button","evidence",`“${span.text}”`);
          quote.type="button";
          quote.setAttribute("aria-label",`Show in original request: ${span.text}`);
          quote.addEventListener("click",()=>selectQuote(span,quote));
          block.append(quote);
          // Multiple source excerpts remain available for conflicting findings.
          if (i===0 || showAllFindings)article.append(block);
          else {
            let more=article.querySelector("details");
            if(!more){
              more=element("details","more-evidence");
              more.append(element("summary","",`More evidence (${row.evidence.length-1})`));
              article.append(more);
            }
            more.append(block);
          }
        }
      } else article.append(element("p","missing-evidence","No explicit answer found in the request."));
      group.append(article);
    }
    if (count) {
      group.hidden=!visible;
      container.append(group);
    }
  }
}

function renderFilters() {
  const container=get("filters");
  container.replaceChildren();
  for (const filter of ["All",...statuses]) {
    const count=filter==="All"?state.model.findings.length:state.model.findings.filter(x=>x.state===filter).length;
    const button=element("button","",`${filter} ${count}`);
    button.type="button";
    if(filter!=="All"){
      button.className=filter.toLowerCase();
      addStatusIcon(button,filter);
    }
    button.setAttribute("aria-pressed",String(state.filter===filter));
    button.addEventListener("click",()=>{
      state.filter=filter;
      showAllFindings=false;
      openTab(get("tab-review"));
      for (const other of container.children) other.setAttribute("aria-pressed",String(button===other));
      get("back-to-finding").hidden=true;
      state.lastQuote=null;
      sourceText.textContent=state.model.source;
      renderFindings();
      announce(`${count} ${filter==="All"?"":filter.toLowerCase()+" "}finding${count===1?"":"s"}.`);
    });
    container.append(button);
  }
}

function recordEdit() {
  forgetUndo();
  state.dirty=true;
  if(copiedReview){copiedReview=false;renderProgress();}
}

function renderChecklist(focusIndex=-1) {
  const container=get("checklist");
  container.replaceChildren();
  if (!state.checklist.length) container.append(element("p","panel-empty","No deliverables could be confirmed from this request. Add a checklist item after you review the scope."));
  let toFocus;
  state.checklist.forEach((item,i)=>{
    const row=element("div","check-row");
    const toggle=element("input");
    const check=element("span","check-cell");
    const tick=document.createElementNS("http://www.w3.org/2000/svg","svg");
    const path=document.createElementNS("http://www.w3.org/2000/svg","path");
    const field=element("input");
    const remove=element("button","icon-button","×");
    toggle.type="checkbox";
    toggle.checked=item.done;
    toggle.setAttribute("aria-label",`Mark deliverable ${i+1} complete`);
    tick.setAttribute("viewBox","0 0 24 24");
    tick.setAttribute("aria-hidden","true");
    path.setAttribute("d","M4 12l5 5L20 6");
    path.setAttribute("fill","none");
    path.setAttribute("stroke","currentColor");
    path.setAttribute("stroke-width","3");
    tick.append(path);
    check.append(toggle,tick);
    field.type="text";
    field.value=item.text;
    field.placeholder="Deliverable";
    field.setAttribute("aria-label",`Deliverable ${i+1}`);
    remove.type="button";
    remove.setAttribute("aria-label",`Remove deliverable ${i+1}`);
    toggle.addEventListener("change",()=>{item.done=toggle.checked;recordEdit();if(toggle.checked)view("tick",{tick});});
    field.addEventListener("input",()=>{item.text=field.value;recordEdit();});
    remove.addEventListener("click",()=>{
      view("list-before",{container,row,removed:true});
      state.checklist.splice(i,1);
      recordEdit();
      renderChecklist(Math.min(i,state.checklist.length-1));
      if (!state.checklist.length) get("add-item").focus();
      announce("Deliverable removed.");
      view("list-after",{container,index:i,removed:true});
    });
    const doneMark=element("span","done-slash","/");
    doneMark.setAttribute("aria-hidden","true");
    row.append(check,field,doneMark,remove);
    container.append(row);
    if (focusIndex===i) toFocus=field;
  });
  if (toFocus) focusVisible(toFocus);
}

function renderQuestions(focusIndex=-1) {
  const list=get("question-list");
  list.replaceChildren();
  const visible=state.questions.slice(0,state.count);
  let toFocus;
  if (!visible.length) list.append(element("p","panel-empty","No open decisions were identified by the review. Check the source before sharing the draft."));
  for (const [phase,title] of [["quote","Before you quote"],["kickoff","Before kickoff"]]) {
    const group=element("div","question-group");
    group.append(element("h4","",title));
    let count=0;
    visible.forEach((question,index)=>{
      if (question.phase!==phase) return;
      count++;
      const row=element("div","question-row");
      const number=element("span","question-number",String(index+1));
      number.setAttribute("aria-hidden","true");
      const body=element("div");
      const editor=element("textarea");
      editor.value=question.text;
      editor.rows=2;
      editor.setAttribute("data-lenis-prevent","");
      editor.setAttribute("aria-label",`Client question ${index+1}`);
      const reason=element("p","question-reason",question.why);
      reason.id=`reason-${index}`;
      editor.setAttribute("aria-describedby",reason.id);
      editor.addEventListener("input",()=>{question.text=editor.value;recordEdit();});
      body.append(editor,reason);
      row.append(number,body);
      group.append(row);
      if(index===focusIndex) toFocus=editor;
    });
    if (count) list.append(group);
  }
  get("more-questions").hidden=visible.length===state.questions.length;
  get("copy-questions").disabled=!visible.length;
  if (toFocus) focusVisible(toFocus);
}

function showResults(model) {
  state.model=model;
  copiedReview=false;
  showAllFindings=false;
  state.checklist=model.checklist.map(x=>({...x}));
  state.questions=model.questions.map(x=>({...x}));
  state.count=4;
  state.filter="All";
  state.dirty=false;
  state.lastQuote=null;
  draft.value=makeDraft(model);
  sourceText.textContent=model.source;
  const quoteCount=model.questions.filter(x=>x.phase==="quote").length;
  get("quote-count").textContent=quoteCount
    ? `${quoteCount} decision${quoteCount===1?"":"s"} could change the work or schedule.`
    : "Review the scope and evidence before sharing.";
  get("go-questions").hidden=!model.questions.length;
  get("empty-state").hidden=true;
  get("source-panel").open=false;
  get("source-panel").hidden=false;
  get("back-to-finding").hidden=true;
  resultBody.hidden=false;
  renderFilters();
  renderFindings();
  renderChecklist();
  renderQuestions();
  openTab(get("tab-review"));
  syncInput();
  focusVisible(get("result-heading"));
  view("review",{findings:get("findings")});
  const counts=statuses.map(status=>`${model.findings.filter(row=>row.state===status).length} ${status.toLowerCase()}`).join(", ");
  toast(`Review ready. ${model.findings.length} findings and ${model.checklist.length} checklist items.`, `Review ready: ${counts}`);
  get("review-summary").textContent=`Review ready: ${counts}`;
}

function review() {
  showError("");
  if (input.value.length>MAX_INPUT || !input.value.trim()) {
    showError(input.value.trim()?"Keep the request to 10,000 characters or fewer.":"Paste a client request or load an example to start.");
    input.focus();
    return;
  }
  const raw=input.value;
  replaceWithAsk("review",()=>showResults(analyze(raw)));
}

function clearWorkspace() {
  state.model=null;
  copiedReview=false;
  showAllFindings=false;
  get("review-summary").textContent="";
  state.checklist=[];
  state.questions=[];
  state.dirty=false;
  state.lastQuote=null;
  input.value="";
  draft.value="";
  sourceText.replaceChildren();
  for (const id of ["findings","checklist","question-list","filters"]) get(id).replaceChildren();
  get("source-panel").open=false;
  get("source-panel").hidden=true;
  resultBody.hidden=true;
  get("empty-state").hidden=false;
  get("result-subtitle").textContent="Evidence, an editable draft, and client questions.";
  showError("");
  syncInput();
  input.focus();
  toast("Workspace cleared.");
}

async function copy(text, success) {
  if (!text.trim()) {
    toast("Enter text to copy.");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    copiedReview=true;
    renderProgress();
    toast(success,"Copied to clipboard");
  } catch {
    const field=get("clipboard-text");
    field.value=text;
    get("clipboard-dialog").showModal();
    field.focus();
    field.select();
  }
}

function loadExample(example, runReview=false) {
  const load=()=>{
    forgetUndo();
    input.value=example.text;
    showError("");
    syncInput();
    if (runReview) showResults(analyze(example.text));
    else {
      focusVisible(input);
      announce("Example loaded. Select Review request to continue.");
    }
  };
  if (runReview) replaceWithAsk("review",load);
  else load();
}

for (const example of EXAMPLES) {
  const button=element("button","",example.label);
  button.type="button";
  button.title=example.text;
  button.addEventListener("click",()=>loadExample(example));
  get("example-buttons").append(button);
}

for (const link of starts) link.addEventListener("click",event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||input.value||state.model)return;
  input.value=EXAMPLES[0].text;
  syncInput(); showError("");
  announce("Sample loaded. Select Review request.");
});
get("undo").addEventListener("click",()=>{
  if (!previousWorkspace) return;
  const saved=previousWorkspace;
  forgetUndo(); restore(saved); toast("Workspace restored.");
});
input.addEventListener("input",()=>{
  forgetUndo(); showError(input.value.length>MAX_INPUT?"Keep the request to 10,000 characters or fewer.":"");syncInput();
});
input.addEventListener("keydown",event=>{
  if (event.key==="Enter"&&(event.metaKey||event.ctrlKey)){event.preventDefault();review();}
});
get("request-form").addEventListener("submit",event=>{event.preventDefault();review();});
get("run-example").addEventListener("click",()=>loadExample(EXAMPLES[0],true));
get("reset-btn").addEventListener("click",()=>replaceWithAsk("clear",clearWorkspace));
get("back-to-finding").addEventListener("click",()=>{
  if (state.lastQuote?.isConnected) focusVisible(state.lastQuote);
  else focusVisible(get("result-heading"));
});
for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click",()=>openTab(tab));
  tab.addEventListener("keydown",event=>{
    const targets={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1};
    if (event.key in targets) {event.preventDefault();openTab(tabs[targets[event.key]],true);}
  });
}
get("show-findings").addEventListener("click",()=>{
  showAllFindings=!showAllFindings;
  renderFindings();
  if(!showAllFindings)focusVisible(get("show-findings"));
});
get("go-questions").addEventListener("click",()=>openTab(get("tab-questions"),true));
draft.addEventListener("input",recordEdit);
get("add-item").addEventListener("click",()=>{
  view("list-before",{container:get("checklist")});
  state.checklist.push({text:"",done:false});
  recordEdit();
  renderChecklist(state.checklist.length-1);
  view("list-after",{container:get("checklist"),index:state.checklist.length-1});
});
get("more-questions").addEventListener("click",()=>{
  const previous=state.count;
  state.count=state.questions.length;
  renderQuestions(previous);
});
get("copy-brief").addEventListener("click",()=>copy(formatBrief(draft.value,state.checklist),"Brief and checklist copied."));
get("copy-questions").addEventListener("click",()=>copy(formatQuestions(state.questions.slice(0,state.count)),"Client questions copied."));
get("help-btn").addEventListener("click",()=>get("help-dialog").showModal());
for (const button of document.querySelectorAll("[data-close]")) button.addEventListener("click",()=>button.closest("dialog").close());
get("keep-edits").addEventListener("click",()=>get("confirm-dialog").close());
get("confirm-dialog").addEventListener("close",()=>{pendingAction=null;});
get("discard-edits").addEventListener("click",()=>{
  const action=pendingAction;
  get("confirm-dialog").close();
  action?.();
});
get("clipboard-dialog").addEventListener("close",()=>{get("clipboard-text").value="";});

syncInput();

// Recover a refresh in the same tab. Consume the snapshot on startup.
const reloadKey="briefready:reload:v1";
window.addEventListener("pagehide",()=>{
  try {
    if(input.value || state.model) sessionStorage.setItem(reloadKey,JSON.stringify(snapshot()));
    else sessionStorage.removeItem(reloadKey);
  } catch { /* Storage may be disabled or full. */ }
});
try {
  const saved=sessionStorage.getItem(reloadKey);
  sessionStorage.removeItem(reloadKey);
  if(saved && performance.getEntriesByType("navigation")[0]?.type==="reload") restore(JSON.parse(saved));
} catch { /* Start with the empty workspace when storage is unavailable. */ }
