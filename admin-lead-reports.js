/* MYDIGI Admin Lead Reports — stage-separated candidate review and CSV export */
(function () {
  'use strict';
  const URL='https://nqkfvzcbooxqmelbktbg.supabase.co';
  const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5xa2Z2emNib294cW1lbGJrdGJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNzgwODAsImV4cCI6MjExMTg1NDA4MH0._BLderMOaeSnX43-nozTo9tNGrP4tot2gRpP7hBzLUM';
  const db=window.supabase.createClient(URL,KEY);
  const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const csv=v=>'"'+String(v==null?'':v).replace(/"/g,'""').replace(/\r?\n/g,' ')+'"';
  const service={payment_follow_up:'Payment Follow-up',angad_follow_up:'ANGAD Business Follow-up',mydigi_site:'MYDIGI SITE',home_maintenance:'Home Maintenance Management'};
  let runs=[],requests=[],active=null;

  function mount(){
    let el=document.getElementById('leadReportRequests'); if(el)return el;
    const app=document.getElementById('app'); if(!app)return null;
    el=document.createElement('section'); el.id='leadReportRequests'; el.className='panel';
    el.innerHTML=`<div class="sectionhead"><div><div class="eyebrow">MYDIGI LEAD GENERATION</div><h2>Discovery Reports</h2><p class="small">Separate genuine-demand and project-opportunity review. All candidates begin unverified.</p></div><button type="button" data-refresh>Refresh</button></div>
      <div class="notice" data-status>Loading…</div>
      <div class="scroll"><table><thead><tr><th>Requested</th><th>Company</th><th>Service / City</th><th>Matches</th><th>Status</th><th>Open</th></tr></thead><tbody data-requests></tbody></table></div>
      <div data-detail hidden style="margin-top:16px"><div class="sectionhead"><h3 data-title>Saved report</h3><div class="actions"><button type="button" data-csv>Export CSV</button><button type="button" data-close>Close</button></div></div>
      <p class="small" data-meta></p><h3>Stage 1 — Genuine Match Chances</h3><div class="scroll"><table><thead><tr><th>Candidate</th><th>Details</th><th>Original source</th><th>Date</th><th>Verification</th></tr></thead><tbody data-stage1></tbody></table></div>
      <h3>Stage 2 — Project Match Chances</h3><div class="scroll"><table><thead><tr><th>Candidate</th><th>Details</th><th>Original source</th><th>Date</th><th>Verification</th></tr></thead><tbody data-stage2></tbody></table></div></div>`;
    app.appendChild(el);
    el.querySelector('[data-refresh]').onclick=load;
    el.querySelector('[data-close]').onclick=()=>el.querySelector('[data-detail]').hidden=true;
    el.querySelector('[data-csv]').onclick=exportCSV;
    return el;
  }
  const status=m=>{const x=mount()?.querySelector('[data-status]');if(x)x.textContent=m;};
  async function load(){
    const root=mount();if(!root)return;status('Loading report requests…');
    const {data:req,error}=await db.from('lead_report_requests').select('*').order('requested_at',{ascending:false}).limit(100);
    if(error){status('Unable to load requests: '+error.message);return;}
    requests=req||[];
    const ids=[...new Set(requests.map(x=>x.discovery_run_id).filter(Boolean))];
    const {data:r,error:re}=ids.length?await db.from('lead_discovery_runs').select('*').in('id',ids):{data:[],error:null};
    if(re){status('Unable to load saved reports: '+re.message);return;}
    runs=r||[];
    const body=root.querySelector('[data-requests]');
    body.innerHTML=requests.map(q=>{const run=runs.find(x=>x.id===q.discovery_run_id)||{};
      return `<tr><td>${esc(q.requested_at?new Date(q.requested_at).toLocaleString():'—')}</td><td>${esc(q.company_id)}</td>
      <td>${esc(service[run.service_interest]||run.service_interest||'—')}<div class="small">${esc(run.location||'')}</div></td>
      <td>${Number(run.result_count)||0}</td><td>${esc(q.status||'pending')}</td><td><button type="button" data-open="${esc(q.id)}">Open</button></td></tr>`;
    }).join('')||'<tr><td colspan="6">No report requests.</td></tr>';
    body.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>open(b.dataset.open));
    status('Loaded '+requests.length+' report request(s).');
  }
  function parseMeta(run){try{return typeof run.search_query==='string'?JSON.parse(run.search_query):(run.search_query||{});}catch(_){return{};}}
  function renderStage(items,target){
    target.innerHTML=items.length?items.map((x,i)=>`<tr><td><strong>${esc(x.title||'Candidate')}</strong><div class="small">${esc(x.candidate_type||'')}</div></td>
      <td>${esc(x.description||'')}</td><td>${x.source_url?`<a href="${esc(x.source_url)}" target="_blank" rel="noopener noreferrer">Open original source</a>`:'No source URL'}</td>
      <td>${esc(x.published_date||'Not supplied')}</td><td><select data-verify="${i}"><option ${/unverified/i.test(x.status||'')?'selected':''}>Unverified</option><option>Verified</option><option>Rejected</option></select></td></tr>`).join(''):'<tr><td colspan="5">No candidates in this stage.</td></tr>';
  }
  function open(id){
    const q=requests.find(x=>x.id===id),run=q&&runs.find(x=>x.id===q.discovery_run_id);if(!run){status('Saved report not found.');return;}
    active=run;const root=mount(),items=Array.isArray(run.results)?run.results:[];
    const stage1=items.filter(x=>x.discovery_stage==='stage_1_genuine_demand');
    const stage2=items.filter(x=>x.discovery_stage==='stage_2_business_activity');
    const meta=parseMeta(run);
    root.querySelector('[data-title]').textContent='Saved discovery report · '+(service[run.service_interest]||run.service_interest);
    root.querySelector('[data-meta]').textContent='City: '+(meta.city||run.location||'—')+' · PIN: '+(meta.pin_code||'Not provided')+' · Genuine: '+stage1.length+' · Project: '+stage2.length+' · Total: '+items.length+' · '+(run.created_at||'');
    renderStage(stage1,root.querySelector('[data-stage1]'));renderStage(stage2,root.querySelector('[data-stage2]'));
    root.querySelector('[data-detail]').hidden=false;
  }
  function exportCSV(){
    if(!active)return;const meta=parseMeta(active),items=Array.isArray(active.results)?active.results:[];
    const rows=[['City','PIN Code','Service','Discovery Stage','Title','Description','Source URL','Source Domain','Published Date','Verification Status'],
      ...items.map(x=>[meta.city||active.location||'',meta.pin_code||'',service[active.service_interest]||active.service_interest,
        x.discovery_stage||'',x.title||'',x.description||'',x.source_url||'',x.source_domain||'',x.published_date||'',x.status||'Unverified'])];
    const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
    const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='MYDIGI-discovery-report.csv';a.click();URL.revokeObjectURL(u);
  }
  async function init(){const {data:s}=await db.auth.getSession();if(!s?.session)return;const {data:ok}=await db.rpc('is_platform_admin');if(ok===true){mount();await load();}}
  window.addEventListener('load',init);db.auth.onAuthStateChange((_e,s)=>{if(s)init();else document.getElementById('leadReportRequests')?.remove();});
})();