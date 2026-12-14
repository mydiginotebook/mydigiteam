/* MYDIGI Admin Lead Reports v3: stage-separated review with a Rejected list, live counts and Return to Report */
(function () {
  'use strict';
  const SUPA_URL='https://nqkfvzcbooxqmelbktbg.supabase.co';
  const SUPA_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5xa2Z2emNib294cW1lbGJrdGJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNzgwODAsImV4cCI6MjExMTg1NDA4MH0._BLderMOaeSnX43-nozTo9tNGrP4tot2gRpP7hBzLUM';
  const db=window.supabase.createClient(SUPA_URL,SUPA_KEY);
  const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const csv=v=>'"'+String(v==null?'':v).replace(/"/g,'""').replace(/\r?\n/g,' ')+'"';
  const service={
    plywood_boards:'Plywood & Boards',doors:'Doors',hardware:'Furniture & Building Hardware',
    interior_design:'Interior Design & Renovation',modular_kitchen:'Modular Kitchen',
    construction:'Construction & Projects',carpentry:'Carpentry & Woodwork',electrical:'Electrical',
    plumbing:'Plumbing & Sanitary',tiles:'Tiles & Flooring',finance:'Finance Requirements',
    business_collaboration:'Business Collaboration / Partner Search',any_business:'Any Business Category',
    payment_follow_up:'Payment Follow-up',angad_follow_up:'ANGAD Business Follow-up',
    mydigi_site:'MYDIGI SITE',home_maintenance:'Home Maintenance Management',
    home_interior:'Home interior design',furniture:'Furniture making',wardrobe_kitchen:'Wardrobe and modular kitchen',
    carpenter_repair:'Carpenter repair work',door_window:'Door and window work',false_ceiling:'False ceiling',
    painting:'Painting work',tiles_flooring:'Tiles and flooring',waterproofing:'Waterproofing and leakage repair',
    renovation:'Home renovation',new_house:'New house construction team',architect_plan:'Architect and house plan',
    contractor_mason:'Contractor and mason',materials:'Construction materials purchase',flat:'New flat required',
    land:'New land required',payment_followup:'Payment follow up',house_purchase:'New house required',
    finance_need:'Finance need',life_insurance:'Life insurance need',digital_marketing:'Digital marketing team required',
    jobs_required:'Jobs required',others:'Others'
  };
  const prospects={
    plywood_shops:'Plywood, boards and laminate shops',hardware_shops:'Building and furniture hardware shops',
    building_materials:'Cement, steel, bricks and sand dealers',tiles_sanitary:'Tiles, marble and sanitary shops',
    furniture_showrooms:'Furniture and modular kitchen showrooms',interior_firms:'Interior designers and decorators',
    architects_engineers:'Architects and civil engineers',contractors_builders:'Contractors and builders',
    construction_projects:'New construction projects'
  };
  const label=k=>{k=String(k||'');if(k.indexOf('prospect:')===0)return 'Prospects: '+(prospects[k.slice(9)]||k.slice(9));return service[k]||k||'—';};
  const statusOf=x=>String(x.status||'unverified').toLowerCase();
  const isRejected=x=>statusOf(x)==='rejected'||x.bucket==='rejected';
  const isStage1=x=>x.discovery_stage==='stage_1_genuine_demand';
  const isProspect=x=>x.discovery_stage==='stage_1_prospect';
  const isStage2=x=>x.discovery_stage==='stage_2_recent_business_activity'||x.discovery_stage==='stage_2_business_activity';
  const isReview=x=>x.discovery_stage==='stage_1_needs_review'||x.bucket==='review';
  let runs=[],requests=[],active=null;

  function mount(){
    let el=document.getElementById('leadReportRequests'); if(el)return el;
    const app=document.getElementById('app'); if(!app)return null;
    el=document.createElement('section'); el.id='leadReportRequests'; el.className='panel';
    const head='<thead><tr><th>Candidate</th><th>Details</th><th>Original source</th><th>Date</th><th>Verification</th></tr></thead>';
    const headRej='<thead><tr><th>Candidate</th><th>Details</th><th>Original source</th><th>Rejected on</th><th>Verification</th></tr></thead>';
    el.innerHTML=`<div class="sectionhead"><div><div class="eyebrow">MYDIGI LEAD GENERATION</div><h2>Discovery Reports</h2><p class="small">Separate genuine-demand, shop/builder/project, needs-review and rejected lists. All candidates begin unverified.</p></div><button type="button" data-refresh>Refresh</button></div>
      <div class="notice" data-status role="status">Loading…</div>
      <div class="scroll"><table><thead><tr><th>Requested</th><th>Company</th><th>Service / City</th><th>Matches</th><th>Status</th><th>Open</th></tr></thead><tbody data-requests></tbody></table></div>
      <div data-detail hidden style="margin-top:16px"><div class="sectionhead"><h3 data-title>Saved report</h3><div class="actions"><button type="button" data-csv>Export CSV</button><button type="button" data-close>Close</button></div></div>
      <div class="notice" data-banner hidden role="status" style="margin:8px 0"></div>
      <p class="small" data-meta></p>
      <h3>Stage 1 — Genuine Match Chances</h3><div class="scroll"><table>${head}<tbody data-stage1></tbody></table></div>
      <h3>Shops, Builders and Projects</h3><div class="scroll"><table>${head}<tbody data-prospects></tbody></table></div>
      <h3>Stage 2 — Project Match Chances</h3><div class="scroll"><table>${head}<tbody data-stage2></tbody></table></div>
      <h3>Needs Manual Review</h3><div class="scroll"><table>${head}<tbody data-review></tbody></table></div>
      <h3>Rejected</h3><div class="scroll"><table>${headRej}<tbody data-rejected></tbody></table></div></div>`;
    app.appendChild(el);
    el.querySelector('[data-refresh]').onclick=load;
    el.querySelector('[data-close]').onclick=()=>{el.querySelector('[data-detail]').hidden=true;active=null;};
    el.querySelector('[data-csv]').onclick=exportCSV;
    return el;
  }
  const status=m=>{const x=mount()?.querySelector('[data-status]');if(x)x.textContent=m;};

  function renderRequests(){
    const root=mount();if(!root)return;
    const body=root.querySelector('[data-requests]');
    body.innerHTML=requests.map(q=>{const run=runs.find(x=>x.id===q.discovery_run_id)||{};
      return `<tr><td>${esc(q.requested_at?new Date(q.requested_at).toLocaleString():'—')}</td><td>${esc(q.company_id)}</td>
      <td>${esc(label(run.service_interest))}<div class="small">${esc(run.location||'')}</div></td>
      <td>${Number(run.result_count)||0}</td><td>${esc(q.status||'pending')}</td><td><button type="button" data-open="${esc(q.id)}">Open</button></td></tr>`;
    }).join('')||'<tr><td colspan="6">No report requests.</td></tr>';
    body.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>open(b.dataset.open));
  }
  async function load(){
    const root=mount();if(!root)return;status('Loading report requests…');
    const {data:req,error}=await db.from('lead_report_requests').select('*').order('requested_at',{ascending:false}).limit(100);
    if(error){status('Unable to load requests: '+error.message);return;}
    requests=req||[];
    const ids=[...new Set(requests.map(x=>x.discovery_run_id).filter(Boolean))];
    const {data:r,error:re}=ids.length?await db.from('lead_discovery_runs').select('*').in('id',ids):{data:[],error:null};
    if(re){status('Unable to load saved reports: '+re.message);return;}
    runs=r||[];
    renderRequests();
    const pending=requests.filter(q=>(q.status||'pending')==='pending').length;
    status('Loaded '+requests.length+' report request(s). Pending: '+pending+'.');
  }
  function parseMeta(run){try{return typeof run.search_query==='string'?JSON.parse(run.search_query):(run.search_query||{});}catch(_){return{};}}
  function details(x){
    const c=x.contact_details&&typeof x.contact_details==='object'?x.contact_details:null;
    const parts=[];
    if(x.description)parts.push(esc(x.description));
    if(x.location_proof)parts.push('<div class="small"><strong>Location:</strong> '+esc(x.location_status||'')+' — '+esc(x.location_proof)+'</div>');
    if(x.reason)parts.push('<div class="small"><strong>Note:</strong> '+esc(x.reason)+'</div>');
    if(x.match)parts.push('<div class="small">Match: '+esc(x.match)+'</div>');
    if(c&&(c.phone||c.website))parts.push('<div class="small">'+(c.phone?'Phone: '+esc(c.phone)+' ':'')+(c.website?'· <a href="'+esc(c.website)+'" target="_blank" rel="noopener noreferrer">Website</a>':'')+'</div>');
    return parts.join('');
  }
  // Server error text instead of "Edge Function returned a non-2xx status code"
  async function serverError(error,data){
    if(data&&data.error)return data.error;
    let msg=(error&&error.message)||'Request failed';
    try{if(error&&error.context&&typeof error.context.json==='function'){const j=await error.context.json();if(j&&j.error)msg=j.error;}}catch(_){}
    return msg;
  }
  function banner(html,kind){
    const b=mount()?.querySelector('[data-banner]');if(!b)return;
    b.hidden=!html;b.innerHTML=html||'';b.style.borderLeft=kind==='error'?'5px solid #b3261e':'5px solid #1f7a4d';
    return b;
  }
  async function setStatus(x,value){
    const {data,error}=await db.functions.invoke('lead-generation-agent',{body:{action:'update_candidate_status',discovery_run_id:active.id,source_url:x.source_url,status:value}});
    if(error||!data||data.error||data.success!==true)throw new Error(await serverError(error,data));
    // The screen changes only after the server confirms the save
    x.status=value.toLowerCase();
    if(value==='Rejected'){x.bucket='rejected';x.rejected_at=new Date().toISOString();}
    else{x.bucket=x.discovery_stage==='stage_1_needs_review'?'review':'lead';delete x.rejected_at;}
    if(typeof data.result_count==='number')active.result_count=data.result_count;
    return data;
  }
  async function change(x,sel,prev){
    const value=sel.value;
    if(!active||!x||!x.source_url){sel.value=prev;status('Cannot save: candidate has no source URL.');return;}
    sel.disabled=true;
    try{
      await setStatus(x,value);
      renderDetail();renderRequests();
      const t=esc(x.title||'Candidate');
      if(value==='Rejected'){
        const b=banner('Rejected: <strong>'+t+'</strong>. It moved to the Rejected list and will not come back in later searches for this company. <button type="button" data-undo class="secondary">Undo</button> <button type="button" data-return>Return to report</button>');
        if(b){b.querySelector('[data-undo]').onclick=async()=>{try{await setStatus(x,'Unverified');renderDetail();renderRequests();banner('Restored: <strong>'+t+'</strong> is back in the report.');}catch(e){banner('Could not undo: '+esc(e.message||e),'error');}};
          b.querySelector('[data-return]').onclick=()=>{banner('');mount().querySelector('[data-detail]').scrollIntoView({behavior:'smooth',block:'start'});};}
      }else{banner('Saved: <strong>'+t+'</strong> marked '+esc(value)+'.');}
      status('Saved: '+value);
    }catch(e){
      sel.value=prev;
      banner('Could not save. Nothing was changed. '+esc(e.message||e),'error');
      status('Could not save verification: '+(e.message||e));
    }finally{sel.disabled=false;}
  }
  function renderStage(items,target,rejectedList){
    target.innerHTML=items.length?items.map((x,i)=>{
      const st=statusOf(x);
      const when=rejectedList?(x.rejected_at?new Date(x.rejected_at).toLocaleDateString():'—'):esc(x.published_date||'Not supplied');
      return `<tr><td><strong>${esc(x.title||'Candidate')}</strong><div class="small">${esc(x.candidate_type||'')}</div></td>
      <td>${details(x)}</td><td>${x.source_url?`<a href="${esc(x.source_url)}" target="_blank" rel="noopener noreferrer">Open original source</a>`:'No source URL'}</td>
      <td>${when}</td><td><select data-verify="${i}" data-prev="${esc(st==='verified'?'Verified':st==='rejected'?'Rejected':'Unverified')}"><option value="Unverified" ${st!=='verified'&&st!=='rejected'?'selected':''}>Unverified</option><option value="Verified" ${st==='verified'?'selected':''}>Verified</option><option value="Rejected" ${st==='rejected'?'selected':''}>Rejected</option></select></td></tr>`;
    }).join(''):'<tr><td colspan="5">No candidates in this list.</td></tr>';
    target.querySelectorAll('[data-verify]').forEach(sel=>{
      sel.onchange=()=>change(items[Number(sel.dataset.verify)],sel,sel.dataset.prev);
    });
  }
  function renderDetail(){
    if(!active)return;
    const root=mount(),items=Array.isArray(active.results)?active.results:[];
    const live=items.filter(x=>!isRejected(x)),rej=items.filter(isRejected);
    const stage1=live.filter(isStage1),pros=live.filter(isProspect),stage2=live.filter(isStage2),rev=live.filter(isReview);
    const meta=parseMeta(active);
    root.querySelector('[data-title]').textContent='Saved discovery report · '+label(active.service_interest);
    root.querySelector('[data-meta]').textContent='City: '+(meta.city||active.location||'—')+' · PIN: '+(meta.pin_code||'Not provided')+' · Genuine: '+stage1.length+' · Shops/builders/projects: '+pros.length+' · Project: '+stage2.length+' · Needs review: '+rev.length+' · Rejected: '+rej.length+' · Total: '+items.length+' · '+(active.created_at||'');
    renderStage(stage1,root.querySelector('[data-stage1]'));renderStage(pros,root.querySelector('[data-prospects]'));
    renderStage(stage2,root.querySelector('[data-stage2]'));renderStage(rev,root.querySelector('[data-review]'));
    renderStage(rej,root.querySelector('[data-rejected]'),true);
    root.querySelector('[data-detail]').hidden=false;
  }
  function open(id){
    const q=requests.find(x=>x.id===id),run=q&&runs.find(x=>x.id===q.discovery_run_id);if(!run){status('Saved report not found.');return;}
    active=run;banner('');renderDetail();
  }
  function exportCSV(){
    if(!active)return;const meta=parseMeta(active),items=Array.isArray(active.results)?active.results:[];
    const rows=[['City','PIN Code','Service','Discovery Stage','Title','Description','Source URL','Source Domain','Published Date','Verification Status','Rejected On','Location Status','Location Proof','Match','Note','Phone','Website'],
      ...items.map(x=>{const c=x.contact_details&&typeof x.contact_details==='object'?x.contact_details:{};
        return [meta.city||active.location||'',meta.pin_code||'',label(active.service_interest),
        x.discovery_stage||'',x.title||'',x.description||'',x.source_url||'',x.source_domain||'',x.published_date||'',x.status||'Unverified',x.rejected_at||'',
        x.location_status||'',x.location_proof||'',x.match||'',x.reason||'',c.phone||'',c.website||''];})];
    const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
    const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='MYDIGI-discovery-report.csv';a.click();URL.revokeObjectURL(u);
  }
  async function init(){const {data:s}=await db.auth.getSession();if(!s?.session)return;const {data:ok}=await db.rpc('is_platform_admin');if(ok===true){mount();await load();}}
  window.addEventListener('load',init);db.auth.onAuthStateChange((_e,s)=>{if(s)init();else document.getElementById('leadReportRequests')?.remove();});
})();
