import React,{useEffect,useMemo,useState} from "react";
import {languages,translate} from "./i18n.js";
import {buildInventoryCsv,buildReorderCart,buildSupplierAllocations,getInventoryFlags,getRemainingRequestedQuantity} from "./workspace.js";

async function api(url,options={}) {
  const response=await fetch(url,{
    credentials:"include",
    headers:{"Content-Type":"application/json",...(options.headers||{})},
    ...options
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||"The request could not be completed.");
  return data;
}

const iconPaths={
  plus:<><path d="M12 5v14M5 12h14"/></>,
  home:<><path d="m3 10 9-7 9 7v10H4V10"/><path d="M9 20v-6h6v6"/></>,
  order:<><path d="M4 5h16l-1.5 15h-13z"/><path d="M8 5a4 4 0 0 1 8 0"/></>,
  list:<><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></>,
  store:<><path d="M3 10h18l-2-6H5z"/><path d="M5 10v10h14V10M9 20v-6h6v6"/></>,
  box:<><path d="m12 3 9 5-9 5-9-5z"/><path d="M3 8v9l9 5 9-5V8M12 13v9"/></>,
  search:<><circle cx="10.8" cy="10.8" r="7.3"/><path d="m16.2 16.2 4.5 4.5"/></>,
  logout:<><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></>,
  globe:<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></>,
  check:<><path d="m5 12 4 4L19 6"/></>,
  truck:<><path d="M3 6h12v11H3zM15 10h4l3 4v3h-7z"/><circle cx="7.5" cy="18" r="1.5"/><circle cx="18" cy="18" r="1.5"/></>,
  users:<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></>,
  shield:<><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/></>,
  help:<><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4.6 1.6c-1 1.1-2.1 1.4-2.1 3M12 17h.01"/></>,
  rupee:<><path d="M5 4h14M5 8h14M5 4c7 0 8 3 8 6s-2 5-8 5h1l9 5"/></>,
  bell:<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
  close:<><path d="m6 6 12 12M18 6 6 18"/></>,
  arrow:<><path d="M5 12h14M13 6l6 6-6 6"/></>,
  clipboard:<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M8 10h8M8 14h8M8 18h5"/></>
};
function Icon({name,size=19}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name]||iconPaths.box}</svg>;
}
function Brand({large=false}) {
  return <div className={"brand "+(large?"brand-large":"")}><span className="brand-mark"><svg viewBox="0 0 28 28" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 4v20M4 14h20"/><rect x="3" y="3" width="22" height="22" rx="6"/></svg></span><span>PHARMA <b>CONNECT</b></span></div>;
}
function Field({label,children}) { return <label className="field"><span>{label}</span>{children}</label>; }
function Empty({text}) { return <div className="empty-state"><span className="empty-icon"><Icon name="box" size={22}/></span><p>{text}</p></div>; }
function Status({value}) { return <span className={"status status-"+String(value||"").replaceAll("_","-")}>{String(value||"").replaceAll("_"," ")}</span>; }
function money(value) { return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(value||0)); }
function compareIdentity(value) { return String(value||"").toLowerCase().replace(/[^a-z0-9]/g,""); }
function getLicenceComparisons(submission,draft) {
  const rows=[
    ["Licence number",submission.licence_number,draft.officialLicenceNumber??submission.official_licence_number??"",true],
    ["Licence form","Form "+submission.licence_form,((draft.officialLicenceForm??submission.official_licence_form)?"Form "+(draft.officialLicenceForm??submission.official_licence_form):""),true],
    ["Licence holder",submission.licence_holder_name,draft.officialHolderName??submission.official_holder_name??"",false],
    ["Premises address",submission.premises_address,draft.officialPremisesAddress??submission.official_premises_address??"",false]
  ];
  return rows.map(([label,submitted,official,strict])=>{
    const left=compareIdentity(submitted),right=compareIdentity(official);
    const matched=!!left&&!!right&&(strict?left===right:left===right||left.includes(right)||right.includes(left));
    return {label,submitted,official,strict,matched,entered:!!right};
  });
}
function fileAsBase64(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result||"").split(",")[1]||"");
    reader.onerror=()=>reject(new Error("The selected document could not be read."));
    reader.readAsDataURL(file);
  });
}

function DashboardArt({role}) {
  if(role==="retailer") return <svg className="identity-svg" viewBox="0 0 260 190" fill="none" aria-hidden="true">
    <path d="M18 153h224" stroke="currentColor" strokeOpacity=".18" strokeWidth="2"/>
    <path d="M44 44h122a12 12 0 0 1 12 12v92H44a12 12 0 0 1-12-12V56a12 12 0 0 1 12-12Z" fill="#fff" stroke="#c9dfcf" strokeWidth="1.5"/>
    <path d="M48 61h80" stroke="#d7e6db" strokeWidth="5" strokeLinecap="round"/>
    <rect x="48" y="77" width="128" height="54" rx="8" fill="#f0f7f2"/>
    <path d="M65 103h30" stroke="#8bb99a" strokeWidth="5" strokeLinecap="round"/>
    <path d="M65 115h52" stroke="#c4d8ca" strokeWidth="4" strokeLinecap="round"/>
    <rect x="139" y="85" width="25" height="34" rx="6" fill="#fff" stroke="#b5d1bd"/>
    <path d="M151.5 91v22m-11-11h22" stroke="#328354" strokeWidth="3" strokeLinecap="round"/>
    <path d="M181 77c27 0 39 14 39 36s-13 32-34 32" stroke="#6ba67c" strokeWidth="2.5" strokeDasharray="4 6"/>
    <circle cx="186" cy="145" r="7" fill="#328354"/><circle cx="186" cy="145" r="3" fill="#fff"/>
    <rect x="175" y="22" width="54" height="39" rx="10" fill="#e3f1e7" stroke="#c7e0ce"/>
    <path d="M190 42h24" stroke="#328354" strokeWidth="3" strokeLinecap="round"/>
    <path d="M202 30v24" stroke="#328354" strokeWidth="3" strokeLinecap="round"/>
    <rect x="15" y="119" width="42" height="35" rx="9" fill="#d8ebde" stroke="#b9d8c2"/>
    <path d="m26 137 7 7 13-15" stroke="#328354" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
  if(role==="supplier") return <svg className="identity-svg" viewBox="0 0 260 190" fill="none" aria-hidden="true">
    <path d="M20 155h222" stroke="currentColor" strokeOpacity=".18" strokeWidth="2"/>
    <path d="m52 70 78-39 78 39v81H52V70Z" fill="#fff" stroke="#c6dce8" strokeWidth="1.5"/>
    <path d="m52 70 78 39 78-39" stroke="#9fc4d8" strokeWidth="1.5"/>
    <path d="M130 109v42" stroke="#9fc4d8" strokeWidth="1.5"/>
    <rect x="68" y="87" width="42" height="37" rx="5" fill="#e7f2f8" stroke="#b8d2e1"/>
    <path d="M89 87v37M68 105h42" stroke="#9ebfd2" strokeWidth="1.5"/>
    <rect x="150" y="87" width="42" height="37" rx="5" fill="#d9eaf3" stroke="#a9c9da"/>
    <path d="M171 87v37M150 105h42" stroke="#8bb4ca" strokeWidth="1.5"/>
    <rect x="104" y="124" width="52" height="27" rx="5" fill="#eff6fa" stroke="#b8d2e1"/>
    <path d="M130 124v27m-26-14h52" stroke="#a9c9da" strokeWidth="1.5"/>
    <path d="M30 54c18-20 36-22 54-8M28 54l2-15m-2 15 15-2" stroke="#4c8eb2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M205 42c21 8 32 24 32 46" stroke="#4c8eb2" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 6"/>
    <circle cx="237" cy="91" r="7" fill="#2f7da5"/><path d="m234 91 2 2 4-5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <rect x="17" y="117" width="35" height="34" rx="9" fill="#e0eef5" stroke="#bdd5e2"/>
    <path d="M25 137h19l-3-9H28l-3 9Zm4 0v5m11-5v5" stroke="#2f7da5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
  return <svg className="identity-svg" viewBox="0 0 260 190" fill="none" aria-hidden="true">
    <path d="M20 154h220" stroke="currentColor" strokeOpacity=".18" strokeWidth="2"/>
    <path d="M130 91 68 49m62 42 68-42m-68 42v69m-62-69 0 59m130-59v59" stroke="#aea2d4" strokeWidth="2.2"/>
    <path d="M130 53c21 0 38 17 38 38s-17 38-38 38-38-17-38-38 17-38 38-38Z" fill="#fff" stroke="#c9c0e2" strokeWidth="1.5"/>
    <path d="M130 70v42m-21-21h42" stroke="#725eaa" strokeWidth="4" strokeLinecap="round"/>
    <rect x="35" y="23" width="53" height="42" rx="10" fill="#f0edfa" stroke="#d7d0eb"/>
    <path d="M49 38h25m-25 8h18" stroke="#806db4" strokeWidth="2.5" strokeLinecap="round"/>
    <rect x="172" y="23" width="53" height="42" rx="10" fill="#f0edfa" stroke="#d7d0eb"/>
    <circle cx="188" cy="39" r="5" stroke="#806db4" strokeWidth="2"/><path d="M198 38h17m-17 9h17" stroke="#806db4" strokeWidth="2" strokeLinecap="round"/>
    <rect x="104" y="139" width="52" height="30" rx="9" fill="#e6e0f5" stroke="#cbc1e5"/>
    <path d="M116 154h28" stroke="#725eaa" strokeWidth="2.5" strokeLinecap="round"/>
    <circle cx="68" cy="108" r="15" fill="#fff" stroke="#c9c0e2"/><path d="M61 108h14m-7-7v14" stroke="#806db4" strokeWidth="2" strokeLinecap="round"/>
    <circle cx="192" cy="108" r="15" fill="#fff" stroke="#c9c0e2"/><path d="M185 108h14m-7-7v14" stroke="#806db4" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}

export default function App() {
  const [user,setUser]=useState(null);
  const [loading,setLoading]=useState(true);
  const [authMode,setAuthMode]=useState("login");
  const [language,setLanguage]=useState(localStorage.getItem("pc-language")||"en");
  const [tab,setTab]=useState("dashboard");
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [overview,setOverview]=useState({});
  const [requests,setRequests]=useState([]);
  const [orders,setOrders]=useState([]);
  const [suppliers,setSuppliers]=useState([]);
  const [medicines,setMedicines]=useState([]);
  const [users,setUsers]=useState([]);
  const [licenceHistory,setLicenceHistory]=useState([]);
  const [licenceFile,setLicenceFile]=useState(null);
  const [ocrState,setOcrState]=useState({status:"idle",progress:0,text:"",confidence:null});
  const [licenceFormData,setLicenceFormData]=useState({licenceNumber:"",licenceForm:"20",licenceState:"Uttar Pradesh",premisesAddress:"",licenceHolderName:"",competentPersonName:""});
  const [evidenceFiles,setEvidenceFiles]=useState({});
  const [adminLicenceSubmissions,setAdminLicenceSubmissions]=useState([]);
  const [businessesNeedingSubmission,setBusinessesNeedingSubmission]=useState([]);
  const [reviewDrafts,setReviewDrafts]=useState({});
  const [inventory,setInventory]=useState([]);
  const [selectedRequest,setSelectedRequest]=useState(null);
  const [requestItems,setRequestItems]=useState([]);
  const [quotations,setQuotations]=useState([]);
  const [allocationPlan,setAllocationPlan]=useState({});
  const [notifications,setNotifications]=useState([]);
  const [stockFilter,setStockFilter]=useState("all");
  const [stockSearch,setStockSearch]=useState("");
  const [query,setQuery]=useState("");
  const [cart,setCart]=useState([]);
  const [authForm,setAuthForm]=useState({fullName:"",email:"",phone:"",password:"",role:"retailer",businessName:"",city:"Meerut",drugLicenseNumber:""});
  const [quoteForm,setQuoteForm]=useState({});
  const [medicineForm,setMedicineForm]=useState({productName:"",brandName:"",salt:"",strength:"",dosageForm:"Tablet",packSize:"10 tablets",manufacturer:""});
  const [stockForm,setStockForm]=useState({medicineId:"",availableQty:"",unitPrice:"",batchNumber:"",expiryDate:""});
  const t=(key)=>translate(language,key);

  useEffect(()=>{
    api("/api/auth/me").then(({user:found})=>{
      setUser(found);
      setLanguage(found.preferredLanguage||language);
    }).catch(()=>{}).finally(()=>setLoading(false));
  },[]);

  useEffect(()=>{
    document.documentElement.lang=language;
    document.documentElement.dir=language==="ur"?"rtl":"ltr";
    localStorage.setItem("pc-language",language);
  },[language]);

  async function refresh() {
    if(!user) return;
    try {
      const [o,r,d,n]=await Promise.all([api("/api/overview"),api("/api/requests"),api("/api/orders"),api("/api/notifications")]);
      setOverview(o); setRequests(r.requests||[]); setOrders(d.orders||[]); setNotifications(n.notifications||[]);
      if(user.role==="retailer") {
        const s=await api("/api/suppliers"); setSuppliers(s.suppliers||[]);
      }
      if(user.role==="supplier") {
        const [i,m]=await Promise.all([api("/api/inventory"),api("/api/medicines")]);
        setInventory(i.inventory||[]); setMedicines(m.medicines||[]);
      }
      if(user.role==="admin") {
        const [u,queue]=await Promise.all([api("/api/admin/users"),api("/api/admin/licence-submissions")]);
        setUsers(u.users||[]);
        setAdminLicenceSubmissions(queue.submissions||[]);
        setBusinessesNeedingSubmission(queue.needsSubmission||[]);
      } else {
        const licenceData=await api("/api/licence/me");
        setLicenceHistory(licenceData.submissions||[]);
      }
    } catch(e) { setError(e.message); }
  }
  useEffect(()=>{refresh();},[user?.id]);

  async function changeLanguage(value) {
    setLanguage(value);
    if(user) {
      try { await api("/api/profile/language",{method:"PATCH",body:JSON.stringify({language:value})}); }
      catch(e) { setError(e.message); }
    }
  }

  async function submitAuth(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const payload=authMode==="login"?{email:authForm.email,password:authForm.password}:{...authForm,language};
      const result=await api(authMode==="login"?"/api/auth/login":"/api/auth/register",{method:"POST",body:JSON.stringify(payload)});
      setUser(result.user); setLanguage(result.user.preferredLanguage||language); setTab("dashboard");
      setNotice(authMode==="register"?"Business registered. Your account is waiting for admin verification.":"");
      setAuthForm({fullName:"",email:"",phone:"",password:"",role:"retailer",businessName:"",city:"Meerut",drugLicenseNumber:""});
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function logout() {
    await api("/api/auth/logout",{method:"POST"}).catch(()=>{});
    setUser(null); setRequests([]); setOrders([]); setCart([]); setNotifications([]); setAllocationPlan({}); setTab("dashboard"); setNotice("");
  }

  async function searchMedicines(value) {
    setQuery(value);
    if(value.trim().length<2) { setMedicines([]); return; }
    try { const data=await api("/api/medicines?q="+encodeURIComponent(value)); setMedicines(data.medicines||[]); }
    catch(e) { setError(e.message); }
  }
  function addToCart(medicine) {
    setCart((old)=>old.some((item)=>item.id===medicine.id)?old:[...old,{...medicine,quantity:1}]);
    setQuery(""); setMedicines([]);
  }
  function updateCart(id,quantity) {
    setCart((old)=>old.map((item)=>item.id===id?{...item,quantity:Math.max(1,Number(quantity)||1)}:item));
  }

  async function createRequest() {
    if(!cart.length) return setError("Add at least one medicine first.");
    setBusy(true); setError(""); setNotice("");
    try {
      const result=await api("/api/requests",{method:"POST",body:JSON.stringify({items:cart.map((item)=>({medicineId:item.id,quantity:item.quantity}))})});
      setCart([]); setTab("requests"); setNotice("Request " + result.request.request_number + " was sent to " + result.suppliersNotified + " verified local suppliers."); await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function openRequest(request) {
    setSelectedRequest(request); setError(""); setQuotations([]); setRequestItems([]); setAllocationPlan({});
    try {
      const data=await api("/api/requests/"+request.id);
      setSelectedRequest(data.request); setRequestItems(data.items||[]);
      if(user.role==="retailer") {
        const q=await api("/api/requests/"+request.id+"/quotations");
        setQuotations(q.quotations||[]);
      }
    } catch(e) { setError(e.message); }
  }

  async function sendQuote() {
    if(!selectedRequest) return;
    const items=requestItems.map((item)=>({
      requestItemId:item.request_item_id,
      quantityAvailable:Number(quoteForm[item.request_item_id]?.qty??item.quantity),
      unitPrice:quoteForm[item.request_item_id]?.price===""||quoteForm[item.request_item_id]?.price==null?NaN:Number(quoteForm[item.request_item_id].price)
    })).filter((item)=>item.quantityAvailable>0);
    if(!items.length||items.some((item)=>!Number.isFinite(item.unitPrice)||item.unitPrice<0)) return setError("Enter a valid quantity and price for at least one medicine.");
    setBusy(true); setError("");
    try {
      await api("/api/requests/"+selectedRequest.id+"/quotations",{method:"POST",body:JSON.stringify({items,deliveryCharge:Number(quoteForm.deliveryCharge||0),etaText:quoteForm.etaText||"To be confirmed"})});
      setNotice("Your quotation has been sent."); setSelectedRequest(null); await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function allocationRemaining(requestItemId,exceptQuoteId=null) {
    return getRemainingRequestedQuantity(requestItems,quotations,allocationPlan,requestItemId,exceptQuoteId);
  }

  function updateAllocationQuantity(quote,item,value) {
    const max=Math.min(Number(item.quantityAvailable||0),allocationRemaining(item.requestItemId,quote.id));
    const desired=value===""?0:Math.max(0,Math.floor(Number(value)||0));
    setAllocationPlan((old)=>({...old,[quote.id]:{...(old[quote.id]||{}),[item.requestItemId]:Math.min(max,desired)}}));
  }

  function fillQuoteRemaining(quote) {
    const next={...(allocationPlan[quote.id]||{})};
    for(const item of quote.items||[]) next[item.requestItemId]=Math.min(Number(item.quantityAvailable||0),allocationRemaining(item.requestItemId,quote.id));
    setAllocationPlan((old)=>({...old,[quote.id]:next}));
  }

  async function submitAllocationPlan() {
    if(!selectedRequest) return;
    const allocations=buildSupplierAllocations(quotations,allocationPlan);
    if(!allocations.length) return setError("Choose at least one medicine quantity from a supplier quote.");
    setBusy(true); setError(""); setNotice("");
    try {
      const result=await api("/api/requests/"+selectedRequest.id+"/allocate",{method:"POST",body:JSON.stringify({allocations})});
      setNotice((result.orders?.length||0)+" supplier order(s) created. Track each delivery in My Orders.");
      setSelectedRequest(null); setAllocationPlan({}); await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function markNotificationRead(notification) {
    try {
      if(!notification.is_read) {
        await api("/api/notifications/"+notification.id+"/read",{method:"PATCH"});
        setNotifications((old)=>old.map((item)=>item.id===notification.id?{...item,is_read:true}:item));
      }
      if(notification.href?.includes("/requests")) { setTab("requests"); setSelectedRequest(null); }
      else if(notification.href?.includes("/orders")) setTab("orders");
    } catch(e) { setError(e.message); }
  }

  function reorderOrder(order) {
    const next=buildReorderCart(order);
    if(!next.length) return setError("This order has no medicine lines that can be reordered.");
    setCart(next); setQuery(""); setTab("order");
    setNotice("Previous order loaded. Review quantities before sending a new request.");
  }

  function exportInventoryCsv() {
    const csv=buildInventoryCsv(inventory);
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob); const link=document.createElement("a");
    link.href=url; link.download="pharma-connect-inventory.csv"; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }

  async function updateOrderStatus(order,status) {
    setBusy(true); setError("");
    try { await api("/api/orders/"+order.id+"/status",{method:"PATCH",body:JSON.stringify({status})}); await refresh(); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function confirmReceipt(order) {
    setBusy(true); setError("");
    try { await api("/api/orders/"+order.id+"/confirm-receipt",{method:"POST"}); await refresh(); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function verifyUser(target,status) {
    setBusy(true); setError("");
    try { await api("/api/admin/users/"+target.id+"/status",{method:"PATCH",body:JSON.stringify({status})}); await refresh(); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function handleLicenceFileChange(file) {
    setLicenceFile(file||null);
    setOcrState({status:"idle",progress:0,text:"",confidence:null});
    if(!file) return;
    if(file.size>5*1024*1024) {
      setOcrState({status:"error",progress:0,text:"",confidence:null,message:"The licence document must be 5 MB or smaller."});
      return;
    }
    setOcrState({status:"scanning",progress:1,text:"",confidence:null});
    try {
      const {scanLicenceDocument}=await import("./licence-ocr.js");
      const result=await scanLicenceDocument(file,progress=>setOcrState(old=>({...old,status:"scanning",progress:progress.progress||old.progress})));
      const allowedForms=user?.role==="supplier"?["20B","21B"]:["20","21"];
      setLicenceFormData(old=>({
        ...old,
        licenceNumber:result.fields.licenceNumber||old.licenceNumber,
        licenceForm:allowedForms.includes(result.fields.licenceForm)?result.fields.licenceForm:old.licenceForm,
        licenceHolderName:result.fields.licenceHolderName||old.licenceHolderName,
        premisesAddress:result.fields.premisesAddress||old.premisesAddress
      }));
      setOcrState({status:"done",progress:100,text:result.text,confidence:result.confidence});
    } catch(e) {
      setOcrState({status:"error",progress:0,text:"",confidence:null,message:e.message||"The document could not be scanned. You can still enter the details manually."});
    }
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(String(value||""));
      setNotice("Verification details copied.");
      setError("");
    } catch {
      setError("Clipboard access was blocked. Select and copy the licence details manually.");
    }
  }

  async function submitLicence(event) {
    event.preventDefault();
    if(!licenceFile) return setError("Choose the drug licence document first.");
    if(licenceFile.size>5*1024*1024) return setError("The licence document must be 5 MB or smaller.");
    setBusy(true); setError(""); setNotice("");
    try {
      const documentBase64=await fileAsBase64(licenceFile);
      await api("/api/licence/submissions",{method:"POST",body:JSON.stringify({
        ...licenceFormData,licenceState:"Uttar Pradesh",documentName:licenceFile.name,
        documentMimeType:licenceFile.type,documentBase64
      })});
      setUser(old=>old?({...old,status:"pending_verification"}):old);
      setLicenceFile(null);
      setOcrState({status:"idle",progress:0,text:"",confidence:null});
      const fileInput=document.getElementById("licence-document-input");
      if(fileInput) fileInput.value="";
      setNotice("Drug licence submitted. Your account will stay pending until an administrator checks the official record.");
      await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function updateReviewDraft(id,key,value) {
    setReviewDrafts(old=>({...old,[id]:{...(old[id]||{}),[key]:value}}));
  }
  async function reviewLicence(submission,status) {
    const draft=reviewDrafts[submission.id]||{};
    const evidenceFile=evidenceFiles[submission.id];
    setBusy(true); setError(""); setNotice("");
    try {
      if(evidenceFile) {
        if(evidenceFile.size>5*1024*1024) throw new Error("Verification evidence must be 5 MB or smaller.");
        const documentBase64=await fileAsBase64(evidenceFile);
        await api("/api/admin/licence-submissions/"+submission.id+"/evidence",{
          method:"POST",
          body:JSON.stringify({documentName:evidenceFile.name,documentMimeType:evidenceFile.type,documentBase64})
        });
      }
      await api("/api/admin/licence-submissions/"+submission.id+"/review",{
        method:"PATCH",
        body:JSON.stringify({
          status,source:draft.source||"up_fsda_directory",reference:draft.reference||"",
          notes:draft.notes||"",sourceChecked:!!draft.sourceChecked,
          officialLicenceNumber:draft.officialLicenceNumber??submission.official_licence_number??"",
          officialLicenceForm:draft.officialLicenceForm??submission.official_licence_form??"",
          officialHolderName:draft.officialHolderName??submission.official_holder_name??"",
          officialPremisesAddress:draft.officialPremisesAddress??submission.official_premises_address??"",
          licenceValidUntil:draft.licenceValidUntil??(submission.licence_valid_until?String(submission.licence_valid_until).slice(0,10):""),
          verificationRecheckOn:draft.verificationRecheckOn??(submission.verification_recheck_on?String(submission.verification_recheck_on).slice(0,10):"")
        })
      });
      setEvidenceFiles(old=>{const copy={...old};delete copy[submission.id];return copy;});
      setNotice(evidenceFile||submission.verification_evidence_name?"Licence review decision and evidence saved.":"Licence review decision saved.");
      await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function addMedicine() {
    setBusy(true); setError("");
    try {
      await api("/api/admin/medicines",{method:"POST",body:JSON.stringify(medicineForm)});
      setMedicineForm({productName:"",brandName:"",salt:"",strength:"",dosageForm:"Tablet",packSize:"10 tablets",manufacturer:""});
      setNotice("Medicine added to the catalogue.");
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function addStock() {
    setBusy(true); setError("");
    try {
      await api("/api/inventory",{method:"POST",body:JSON.stringify(stockForm)});
      setStockForm({medicineId:"",availableQty:"",unitPrice:"",batchNumber:"",expiryDate:""});
      setNotice("Stock details saved."); await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const nav=useMemo(()=>{
    if(user?.role==="retailer") return [["dashboard","home","dashboard"],["order","plus","orderMedicines"],["requests","list","myRequests"],["orders","box","myOrders"],["suppliers","store","suppliers"],["licence","shield","licence"],["notifications","bell","notifications"]];
    if(user?.role==="supplier") return [["dashboard","home","dashboard"],["requests","list","newRequests"],["stock","box","stock"],["orders","truck","myOrders"],["licence","shield","licence"],["notifications","bell","notifications"]];
    return [["dashboard","home","dashboard"],["verification","shield","verification"],["catalogue","plus","catalogue"],["orders","list","myOrders"],["notifications","bell","notifications"]];
  },[user?.role]);

  if(loading) return <div className="loading-screen"><Brand/><span>{t("welcome")}</span></div>;

  const languagePicker=<label className="language-control"><Icon name="globe" size={17}/><select value={language} onChange={(event)=>changeLanguage(event.target.value)} aria-label={t("language")}>{languages.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>;

  if(!user) return <main className="auth-wrap">
    <section className="auth-brand">
      <Brand large/>
      <div className="auth-message">
        <span className="eyebrow">B2B MEDICINE PROCUREMENT</span>
        <h1>One platform.<br/>Multiple suppliers.<br/><em>Easy ordering.</em></h1>
        <p>Find medicines, compare supplier rates and manage orders in one simple place.</p>
        <div className="auth-points"><span><Icon name="check" size={15}/> Simple ordering</span><span><Icon name="check" size={15}/> Verified businesses</span><span><Icon name="check" size={15}/> 13 languages</span></div>
      </div>
      <small>Built for everyday pharmacy businesses in India.</small>
    </section>
    <section className="auth-panel">
      <div className="auth-top">{languagePicker}</div>
      <form className="auth-card" onSubmit={submitAuth}>
        <div><span className="eyebrow">PHARMA CONNECT ACCOUNT</span><h2>{t(authMode==="login"?"welcome":"createAccount")}</h2><p>{t("subtitle")}</p></div>
        {authMode==="register"&&<>
          <Field label={t("fullName")}><input required autoComplete="name" value={authForm.fullName} onChange={(e)=>setAuthForm({...authForm,fullName:e.target.value})}/></Field>
          <Field label={t("accountType")}><select value={authForm.role} onChange={(e)=>setAuthForm({...authForm,role:e.target.value})}><option value="retailer">{t("retailer")}</option><option value="supplier">{t("supplier")}</option></select></Field>
          <Field label={t("businessName")}><input required value={authForm.businessName} onChange={(e)=>setAuthForm({...authForm,businessName:e.target.value})}/></Field>
          <div className="form-grid"><Field label={t("phone")}><input inputMode="tel" value={authForm.phone} onChange={(e)=>setAuthForm({...authForm,phone:e.target.value})}/></Field><Field label={t("city")}><input required value={authForm.city} onChange={(e)=>setAuthForm({...authForm,city:e.target.value})}/></Field></div>
          <Field label={t("licence")}><input value={authForm.drugLicenseNumber} onChange={(e)=>setAuthForm({...authForm,drugLicenseNumber:e.target.value})}/></Field>
        </>}
        <Field label={t("email")}><input type="email" autoComplete="email" required value={authForm.email} onChange={(e)=>setAuthForm({...authForm,email:e.target.value})}/></Field>
        <Field label={t("password")}><input type="password" autoComplete={authMode==="login"?"current-password":"new-password"} minLength={10} required value={authForm.password} onChange={(e)=>setAuthForm({...authForm,password:e.target.value})}/></Field>
        <button className="btn btn-primary btn-full" disabled={busy}>{busy?"Please wait…":t(authMode==="login"?"signIn":"createAccount")}<Icon name="arrow" size={16}/></button>
        {error&&<div className="alert alert-error" role="alert">{error}</div>}
        <p className="auth-switch">{t(authMode==="login"?"noAccount":"haveAccount")} <button type="button" className="text-button" onClick={()=>{setAuthMode(authMode==="login"?"register":"login");setError("");}}>{t(authMode==="login"?"createAccount":"signIn")}</button></p>
        {authMode==="register"&&<p className="fine-print">Business accounts remain pending until an administrator verifies the submitted business and licence details.</p>}
      </form>
    </section>
  </main>;

  const pending=user.role!=="admin"&&user.status!=="active";
  const title=nav.find((item)=>item[0]===tab)?.[2]||"dashboard";
  const unreadNotifications=notifications.filter((item)=>!item.is_read).length;
  const inventorySummary=inventory.reduce((summary,item)=>{const flags=getInventoryFlags(item);if(flags.lowStock)summary.lowStock++;if(flags.expiring)summary.expiring++;if(flags.expired)summary.expired++;return summary;},{lowStock:0,expiring:0,expired:0});
  const filteredInventory=inventory.filter((item)=>{const flags=getInventoryFlags(item);const match=stockFilter==="all"||(stockFilter==="low"&&flags.lowStock)||(stockFilter==="expiring"&&flags.expiring)||(stockFilter==="expired"&&flags.expired);const text=[item.product_name,item.brand_name,item.strength,item.batch_number].filter(Boolean).join(" ").toLowerCase();return match&&text.includes(stockSearch.toLowerCase());});
  const selectedSupplierAllocations=buildSupplierAllocations(quotations,allocationPlan);
  const selectedAllocationUnits=selectedSupplierAllocations.reduce((sum,allocation)=>sum+allocation.items.reduce((subtotal,item)=>subtotal+item.quantity,0),0);

  return <div className={"app-shell role-"+user.role}>
    <aside className="sidebar">
      <Brand/>
      <div className="side-label">WORKSPACE</div><div className="sidebar-role">{user.role==="retailer"?"Medical store":user.role==="supplier"?"Wholesaler account":"Platform administrator"}</div>
      <nav>{nav.map(([id,icon,key])=><button type="button" key={id} className={"nav-item "+(tab===id?"active":"")} onClick={()=>{setTab(id);setSelectedRequest(null);}}><Icon name={icon}/><span>{t(key)}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="user-mini"><span className="avatar">{(user.fullName||"P").slice(0,1).toUpperCase()}</span><div><strong>{user.fullName}</strong><small>{user.role==="retailer"?t("retailer"):user.role==="supplier"?t("supplier"):"Admin"}</small></div></div><button type="button" className="nav-item logout-btn" onClick={logout}><Icon name="logout"/><span>{t("logout")}</span></button></div>
    </aside>
    <main className="main-area">
      <header className="topbar">
        <div><span className="eyebrow">{user.business?.name||"PHARMA CONNECT"}</span><h1>{t(title)}</h1></div>
        <div className="top-actions"><button type="button" className="icon-btn notification-trigger" title={t("notifications")} aria-label={t("notifications")} onClick={()=>setTab("notifications")}><Icon name="bell"/>{unreadNotifications>0&&<span className="notification-count">{unreadNotifications>99?"99+":unreadNotifications}</span>}</button>{languagePicker}<button type="button" className="icon-btn" title={t("logout")} onClick={logout}><Icon name="logout"/></button></div>
      </header>
      {pending&&<div className="alert alert-pending"><Icon name="shield"/><span>{t("pendingNotice")}</span></div>}
      {notice&&<div className="alert alert-success"><Icon name="check"/><span>{notice}</span><button type="button" className="alert-close" onClick={()=>setNotice("")}><Icon name="close" size={15}/></button></div>}
      {error&&<div className="alert alert-error"><span>{error}</span><button type="button" className="alert-close" onClick={()=>setError("")}><Icon name="close" size={15}/></button></div>}

      {tab==="dashboard"&&<section className={"page-content pos-dashboard pos-"+user.role}>
        <div className={"pos-hero pos-hero-"+user.role}>
          <div className="pos-hero-copy">
            <span className="pos-overline"><span className="pos-overline-dot"></span>{user.role==="retailer"?"PHARMACY COUNTER · BUYING DESK":user.role==="supplier"?"WHOLESALE DESK · SUPPLY CONTROL":"PLATFORM CONTROL · ADMIN CENTRE"}</span>
            <h2>{user.role==="retailer"?"Keep your shelves ready.":user.role==="supplier"?"Move medicines. Move business.":"Keep the medicine network in check."}</h2>
            <p>{user.role==="retailer"?"Create one medicine list, receive quotes from verified wholesalers and choose the supply that works for your store.":user.role==="supplier"?"See local pharmacy demand, send clear quotations and keep your inventory and fulfilment in sync.":"Review business credentials, maintain the catalogue and monitor procurement activity across the network."}</p>
            <div className="pos-hero-actions">
              {user.role==="retailer"?<><button type="button" className="pos-action-primary" onClick={()=>setTab("order")}><Icon name="plus" size={16}/> Create medicine list</button><button type="button" className="pos-action-secondary" onClick={()=>setTab("requests")}>Compare quotations <Icon name="arrow" size={14}/></button></>:user.role==="supplier"?<><button type="button" className="pos-action-primary" onClick={()=>setTab("requests")}>Open request desk <Icon name="arrow" size={15}/></button><button type="button" className="pos-action-secondary" onClick={()=>setTab("stock")}><Icon name="box" size={15}/> Update inventory</button></>:<><button type="button" className="pos-action-primary" onClick={()=>setTab("verification")}><Icon name="shield" size={15}/> Review businesses</button><button type="button" className="pos-action-secondary" onClick={()=>setTab("catalogue")}><Icon name="plus" size={15}/> Manage catalogue</button></>}
            </div>
          </div>
          <div className="pos-hero-visual">
            <DashboardArt role={user.role}/>
            <div className="pos-visual-label"><span>{user.role==="retailer"?"COUNTER 01":user.role==="supplier"?"DISPATCH 02":"CONTROL 03"}</span><strong>{user.role==="retailer"?"Buying made clear":user.role==="supplier"?"Supply made visible":"Trust by design"}</strong></div>
          </div>
          <span className="pos-hero-code">PC / {user.role==="retailer"?"RETAIL":user.role==="supplier"?"SUPPLY":"ADMIN"}</span>
        </div>

        <div className="pos-metrics">
          {(user.role==="retailer"?[[t("myRequests"),overview.openRequests||0,"list","Purchase requests"],[t("activeOrders"),overview.activeOrders||0,"truck","Orders in progress"],[t("verifiedSuppliers"),overview.verifiedSuppliers||0,"store","Verified wholesalers"]]:user.role==="supplier"?[[t("newRequests"),overview.newRequests||0,"list","Retailer requirements"],[t("requests"),overview.quotations||0,"clipboard","Quotations submitted"],[t("activeOrders"),overview.activeOrders||0,"truck","Orders to fulfil"]]:[[t("pendingBusinesses"),overview.pendingBusinesses||0,"shield","Awaiting review"],[t("requests"),overview.requests||0,"list","Purchase requests"],[t("myOrders"),overview.orders||0,"box","Orders on platform"]]).map(([label,value,icon,caption],index)=><div className="pos-metric" key={label}><span className="pos-metric-icon"><Icon name={icon} size={18}/></span><span className="pos-metric-copy"><small>{label}</small><strong>{value}</strong><em>{caption}</em></span><span className="pos-metric-index">0{index+1}</span></div>)}
        </div>

        <div className="pos-workspace-grid">
          <section className="pos-panel">
            <div className="pos-panel-heading">
              <div><span className="pos-section-kicker">{user.role==="retailer"?"RECENT ACTIVITY":user.role==="supplier"?"INCOMING REQUIREMENTS":"VERIFICATION QUEUE"}</span><h3>{user.role==="retailer"?"Your recent supplier orders":user.role==="supplier"?"Requests from medical stores":"Businesses waiting for review"}</h3><p>{user.role==="retailer"?"A quick view of orders placed through Pharma Connect.":user.role==="supplier"?"Open a request to review quantities and prepare a quotation.":"Check business details and licence information before approval."}</p></div>
              <button type="button" className="pos-link-action" onClick={()=>setTab(user.role==="retailer"?"orders":user.role==="supplier"?"requests":"verification")}>View all <Icon name="arrow" size={14}/></button>
            </div>
            <div className="pos-activity-list">
              {user.role==="retailer"&&(orders.length===0?<Empty text={t("noOrders")}/>:orders.slice(0,5).map((item,index)=><button type="button" className="pos-activity-row" key={item.id} onClick={()=>setTab("orders")}><span className="pos-row-index">0{index+1}</span><span className="pos-row-icon"><Icon name="box" size={17}/></span><span className="pos-row-main"><strong>{item.order_number}</strong><small>{item.supplier_business||"Supplier order"} · {money(item.total_amount)}</small></span><Status value={item.status}/><Icon name="arrow" size={14}/></button>))}
              {user.role==="supplier"&&(requests.length===0?<Empty text={t("noRequests")}/>:requests.slice(0,5).map((item,index)=><button type="button" className="pos-activity-row" key={item.id} onClick={()=>{setTab("requests");openRequest(item);}}><span className="pos-row-index">0{index+1}</span><span className="pos-row-icon"><Icon name="clipboard" size={17}/></span><span className="pos-row-main"><strong>{item.request_number}</strong><small>{item.retailer_business||item.retailer_name||"Medical store"} · {item.item_count||0} items</small></span><Status value={item.status}/><Icon name="arrow" size={14}/></button>))}
              {user.role==="admin"&&(users.filter((item)=>item.status==="pending_verification").length===0?<Empty text="No businesses are waiting for verification."/>:users.filter((item)=>item.status==="pending_verification").slice(0,5).map((item,index)=><div className="pos-activity-row pos-admin-row" key={item.id}><span className="pos-row-index">0{index+1}</span><span className="pos-row-icon"><Icon name={item.role==="supplier"?"store":"users"} size={17}/></span><span className="pos-row-main"><strong>{item.business_name||item.full_name}</strong><small>{item.role==="supplier"?"Wholesaler":"Medical store"} · {item.city} · Licence: {item.drug_license_number||"Not provided"}</small></span><Status value={item.status}/><button type="button" className="pos-review-action" onClick={()=>setTab("verification")}>Review</button></div>))}
            </div>
          </section>

          <aside className="pos-side-stack">
            {user.role==="retailer"&&<>
              <section className="pos-side-card pos-counter-card">
                <div className="pos-side-top"><span className="pos-side-icon"><Icon name="store" size={18}/></span><span className="pos-side-tag">BUYING COUNTER</span></div>
                <h3>Today's medicine list</h3><p>Build a single request for all the medicines your store needs.</p>
                <div className="pos-counter-total"><strong>{cart.length}</strong><span>medicine items in your draft list</span></div>
                <button type="button" className="pos-side-button" onClick={()=>setTab("order")}>{cart.length?"Continue your list":"Start a medicine list"} <Icon name="arrow" size={14}/></button>
              </section>
              <section className="pos-side-card pos-network-card">
                <div className="pos-side-top"><span className="pos-side-icon"><Icon name="users" size={18}/></span><span className="pos-side-tag">LOCAL NETWORK</span></div>
                <div className="pos-network-total">{overview.verifiedSuppliers||0}<small>verified wholesalers</small></div>
                <p>Suppliers available for relevant medicine requests in your service area.</p>
                <button type="button" className="pos-text-action" onClick={()=>setTab("suppliers")}>Browse suppliers <Icon name="arrow" size={14}/></button>
              </section>
            </>}
            {user.role==="supplier"&&<>
              <section className="pos-side-card pos-stock-card">
                <div className="pos-side-top"><span className="pos-side-icon"><Icon name="box" size={18}/></span><span className="pos-side-tag">INVENTORY DESK</span></div>
                <div className="pos-stock-total">{inventory.length}<small>listed stock items</small></div>
                <p>Keep quantities, prices, batch numbers and expiry details current.</p>
                <button type="button" className="pos-side-button" onClick={()=>setTab("stock")}>Manage inventory <Icon name="arrow" size={14}/></button>
              </section>
              <section className="pos-side-card pos-demand-card">
                <div className="pos-side-top"><span className="pos-side-icon"><Icon name="clipboard" size={18}/></span><span className="pos-side-tag">REQUEST DESK</span></div>
                <div className="pos-network-total">{overview.newRequests||0}<small>new retailer requests</small></div>
                <p>Review demand and send availability-backed quotations.</p>
                <button type="button" className="pos-text-action" onClick={()=>setTab("requests")}>Open incoming requests <Icon name="arrow" size={14}/></button>
              </section>
            </>}
            {user.role==="admin"&&<>
              <section className="pos-side-card pos-admin-queue">
                <div className="pos-side-top"><span className="pos-side-icon"><Icon name="shield" size={18}/></span><span className="pos-side-tag">TRUST & VERIFICATION</span></div>
                <div className="pos-stock-total">{users.filter((item)=>item.status==="pending_verification").length}<small>businesses to review</small></div>
                <p>Licence details should be checked before a business gets marketplace access.</p>
                <button type="button" className="pos-side-button" onClick={()=>setTab("verification")}>Open review queue <Icon name="arrow" size={14}/></button>
              </section>
              <section className="pos-side-card pos-admin-network">
                <div className="pos-side-top"><span className="pos-side-icon"><Icon name="users" size={18}/></span><span className="pos-side-tag">NETWORK SNAPSHOT</span></div>
                <div className="pos-admin-breakdown"><span><strong>{users.filter((item)=>item.role==="retailer").length}</strong><small>Medical stores</small></span><span><strong>{users.filter((item)=>item.role==="supplier").length}</strong><small>Wholesalers</small></span></div>
                <p>Manage the verified business ecosystem from one place.</p>
                <button type="button" className="pos-text-action" onClick={()=>setTab("catalogue")}>Open medicine catalogue <Icon name="arrow" size={14}/></button>
              </section>
            </>}
          </aside>
        </div>
      </section>}

      {tab==="order"&&user.role==="retailer"&&<section className="page-content">
        <div className="section-heading"><div><h2>{t("newOrder")}</h2><p>Choose medicines and quantities, then send one request to local suppliers.</p></div></div>
        {!pending?<><div className="search-wrap"><Icon name="search"/><input value={query} onChange={(e)=>searchMedicines(e.target.value)} placeholder={t("searchMedicine")}/></div>
          {medicines.length>0&&<div className="search-results">{medicines.map((medicine)=><button type="button" key={medicine.id} className="search-result" onClick={()=>addToCart(medicine)}><span><strong>{medicine.product_name}</strong><small>{[medicine.brand_name,medicine.strength,medicine.dosage_form,medicine.pack_size].filter(Boolean).join(" · ")}</small></span><Icon name="plus"/></button>)}</div>}
          {query.length>=2&&medicines.length===0&&<p className="muted-text">{t("noMedicines")}</p>}
          <div className="panel"><div className="panel-title"><h3>{t("newOrder")}</h3><span>{cart.length} {t("quantity")}</span></div>
            {cart.length===0?<Empty text="Search and add medicines to start your request."/>:cart.map((item)=><div className="cart-row" key={item.id}><div><strong>{item.product_name}</strong><small>{[item.brand_name,item.strength,item.pack_size].filter(Boolean).join(" · ")}</small></div><Field label={t("quantity")}><input type="number" min="1" value={item.quantity} onChange={(e)=>updateCart(item.id,e.target.value)}/></Field><button type="button" className="icon-btn" onClick={()=>setCart((old)=>old.filter((x)=>x.id!==item.id))} aria-label="Remove"><Icon name="close"/></button></div>)}
            <button type="button" className="btn btn-primary" disabled={!cart.length||busy} onClick={createRequest}>{t("sendRequest")} <Icon name="arrow" size={16}/></button>
          </div>
        </>:<Empty text={t("pendingNotice")}/>}
      </section>}

      {tab==="requests"&&<section className="page-content">
        <div className="section-heading"><div><h2>{t(user.role==="supplier"?"newRequests":"myRequests")}</h2><p>Requests and supplier responses in one place.</p></div></div>
        {selectedRequest?<div className="panel">
          <button type="button" className="text-button" onClick={()=>setSelectedRequest(null)}>← {t("back")}</button>
          <div className="panel-title"><h3>{selectedRequest.request_number}</h3><Status value={selectedRequest.status}/></div>
          <div className="simple-list">{requestItems.map((item)=><div className="list-row" key={item.request_item_id}><div className="list-main"><strong>{item.product_name}</strong><small>{[item.brand_name,item.strength,item.dosage_form,item.pack_size].filter(Boolean).join(" · ")}</small></div><span className="quantity-pill">{t("quantity")}: {item.quantity}</span></div>)}</div>
          {user.role==="supplier"&&!pending?<div className="quote-form"><h3>{t("sendQuote")}</h3>
            {requestItems.map((item)=><div className="quote-row" key={item.request_item_id}><div><strong>{item.product_name}</strong><small>{item.strength} · {t("quantity")} {item.quantity}</small></div><Field label={t("available")}><input type="number" min="0" defaultValue={item.quantity} onChange={(e)=>setQuoteForm((old)=>({...old,[item.request_item_id]:{...old[item.request_item_id],qty:e.target.value}}))}/></Field><Field label={t("price")}><input type="number" min="0" step="0.01" required onChange={(e)=>setQuoteForm((old)=>({...old,[item.request_item_id]:{...old[item.request_item_id],price:e.target.value}}))}/></Field></div>)}
            <div className="form-grid"><Field label={t("deliveryCharge")}><input type="number" min="0" value={quoteForm.deliveryCharge||""} onChange={(e)=>setQuoteForm((old)=>({...old,deliveryCharge:e.target.value}))}/></Field><Field label={t("delivery")}><input value={quoteForm.etaText||""} placeholder="e.g. 3 hours" onChange={(e)=>setQuoteForm((old)=>({...old,etaText:e.target.value}))}/></Field></div>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={sendQuote}>{t("sendQuote")}</button>
          </div>:user.role==="retailer"?<div className="quote-list"><div className="quote-section-head"><div><h3>{t("compare")}</h3><p>Choose quantities from one or more suppliers. The app prevents over-ordering.</p></div><span className="quote-count">{quotations.length} quotes</span></div>{quotations.length===0?<Empty text={t("noQuotes")}/>:<>{quotations.map((quote)=><div className="quote-card split-quote-card" key={quote.id}><div className="quote-card-head"><div><strong>{quote.business_name}</strong><small>{quote.city} · {quote.eta_text||t("delivery")}</small></div><div className="quote-price-block"><strong>{money(quote.landedTotal)}</strong><small>Indicative total</small></div></div><div className="split-quote-lines">{quote.items.map((item,index)=>{const line=requestItems.find((entry)=>entry.request_item_id===item.requestItemId);const maxQty=Math.min(Number(item.quantityAvailable||0),allocationRemaining(item.requestItemId,quote.id));return <div className="split-quote-line" key={item.requestItemId||index}><div className="split-quote-medicine"><strong>{line?.product_name||"Requested medicine"}</strong><small>{line?[line.strength,line.pack_size].filter(Boolean).join(" · "):""} · {item.quantityAvailable} available · {money(item.unitPrice)} each</small></div><Field label={t("allocateQuantity")}><input aria-label={t("allocateQuantity")+" "+(line?.product_name||"medicine")} type="number" min="0" max={maxQty} step="1" value={allocationPlan[quote.id]?.[item.requestItemId]??0} onChange={(event)=>updateAllocationQuantity(quote,item,event.target.value)} disabled={maxQty===0}/></Field></div>})}</div><div className="split-quote-actions"><span>{quote.eta_text||t("delivery")} · {money(quote.delivery_charge)} delivery</span><button type="button" className="text-button" disabled={busy||!quote.items.some((item)=>allocationRemaining(item.requestItemId,quote.id)>0)} onClick={()=>fillQuoteRemaining(quote)}>{t("fillRemaining")}</button></div></div>)}<div className="allocation-submit"><div><strong>{selectedAllocationUnits} {t("selectedItems")}</strong><small>{selectedSupplierAllocations.length} supplier(s) selected. Quantities are checked again before order creation.</small></div><button type="button" className="btn btn-primary" disabled={busy||!selectedSupplierAllocations.length} onClick={submitAllocationPlan}>{t("placeSelectedOrders")} <Icon name="arrow" size={15}/></button></div></>}</div>:null}
        </div>:requests.length===0?<Empty text={t("noRequests")}/>:<div className="simple-list">{requests.map((request)=><button type="button" className="list-row list-button" key={request.id} onClick={()=>openRequest(request)}><span className="list-icon"><Icon name="list"/></span><span className="list-main"><strong>{request.request_number}</strong><small>{user.role==="supplier"?(request.retailer_business||request.retailer_name):new Date(request.created_at).toLocaleString()}</small></span><span className="quantity-pill">{request.item_count} items</span><Status value={request.status}/><Icon name="arrow" size={15}/></button>)}</div>}
      </section>}

      {tab==="notifications"&&<section className="page-content">
        <div className="section-heading"><div><h2>{t("notifications")}</h2><p>Order, quotation and account updates in one place.</p></div><span className="quantity-pill">{unreadNotifications} unread</span></div>
        {notifications.length===0?<Empty text={t("noNotifications")}/>:<div className="notification-list">{notifications.map((notification)=><article className={"notification-card "+(!notification.is_read?"is-unread":"")} key={notification.id}><span className="notification-symbol"><Icon name="bell" size={17}/></span><div className="notification-copy"><strong>{notification.title}</strong><p>{notification.message}</p><small>{new Date(notification.created_at).toLocaleString(language==="en"?"en-IN":language)}</small></div><div className="notification-actions">{!notification.is_read&&<button type="button" className="btn btn-outline btn-small" onClick={()=>markNotificationRead(notification)}>{t("markRead")}</button>}{notification.href&&<button type="button" className="text-button" onClick={()=>markNotificationRead(notification)}>Open <Icon name="arrow" size={13}/></button>}</div></article>)}</div>}
      </section>}


      {tab==="licence"&&user.role!=="admin"&&<section className="page-content licence-page">
        <div className="section-heading"><div><h2>Drug licence verification</h2><p>Submit the licence for your licensed business premises. Government-record checking is completed by an authorised administrator.</p></div></div>
        {licenceHistory[0]&&<div className="licence-current panel">
          <div className="licence-current-head"><div><span className="eyebrow">LATEST SUBMISSION</span><h3>{licenceHistory[0].licence_number}</h3></div><Status value={licenceHistory[0].status}/></div>
          <div className="licence-summary-grid">
            <div><small>Licence form</small><strong>Form {licenceHistory[0].licence_form}</strong></div>
            <div><small>State</small><strong>{licenceHistory[0].licence_state}</strong></div>
            <div><small>Submitted</small><strong>{new Date(licenceHistory[0].submitted_at).toLocaleDateString("en-IN")}</strong></div>
          </div>
          <a className="btn btn-outline btn-small" href={"/api/licence/submissions/"+licenceHistory[0].id+"/document"} target="_blank" rel="noreferrer"><Icon name="clipboard" size={14}/> Open submitted document</a>
          <p className="licence-hint">Uploading a document does not make the business verified. Your account is activated only after the official-source check is recorded.</p>
          {(licenceHistory[0].events||[]).length>0&&<div className="licence-timeline"><strong>Verification history</strong>{licenceHistory[0].events.map(event=><div className="licence-event" key={event.id}><span className="licence-event-dot"></span><div><strong>{String(event.event_type).replaceAll("_"," ")}</strong><small>{event.notes||event.reference||"Status updated"} · {new Date(event.created_at).toLocaleString("en-IN")}</small></div></div>)}</div>}
        </div>}
        <form className="panel licence-submit-panel" onSubmit={submitLicence}>
          <div className="panel-title"><div><h3>{licenceHistory.length?"Submit an updated licence":"Submit your drug licence"}</h3><p>First release supports Uttar Pradesh retail and wholesale licences.</p></div><span className="licence-step">01 / DOCUMENT</span></div>
          <div className="form-grid">
            <Field label="Drug licence number"><input required maxLength="100" value={licenceFormData.licenceNumber} onChange={e=>setLicenceFormData({...licenceFormData,licenceNumber:e.target.value})} placeholder="Enter exactly as printed on licence"/></Field>
            <Field label="Licence form"><select required value={licenceFormData.licenceForm} onChange={e=>setLicenceFormData({...licenceFormData,licenceForm:e.target.value})}>{(user.role==="supplier"?[["20B","Form 20B · Wholesale"],["21B","Form 21B · Wholesale"]]:[["20","Form 20 · Retail"],["21","Form 21 · Retail"]]).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field>
            <Field label="Licensing state"><input value="Uttar Pradesh" readOnly/></Field>
            <Field label="Licence holder / firm name"><input required maxLength="160" value={licenceFormData.licenceHolderName} onChange={e=>setLicenceFormData({...licenceFormData,licenceHolderName:e.target.value})} placeholder="Name as shown on licence"/></Field>
            <Field label="Competent person / pharmacist (if applicable)"><input maxLength="160" value={licenceFormData.competentPersonName} onChange={e=>setLicenceFormData({...licenceFormData,competentPersonName:e.target.value})} placeholder="Enter name where applicable"/></Field>
          </div>
          <Field label="Licensed premises address"><textarea required minLength="8" maxLength="500" rows="3" value={licenceFormData.premisesAddress} onChange={e=>setLicenceFormData({...licenceFormData,premisesAddress:e.target.value})} placeholder="Full address exactly matching the licensed premises"/></Field>
          <div className="licence-upload-box">
            <div><strong>Licence document</strong><small>PDF, JPG, PNG or WebP · Maximum 5 MB</small></div>
            <input id="licence-document-input" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" required onChange={e=>handleLicenceFileChange(e.target.files?.[0]||null)}/>
            {licenceFile&&<span className="licence-file-name"><Icon name="clipboard" size={14}/>{licenceFile.name} · {(licenceFile.size/1024/1024).toFixed(2)} MB</span>}
            {ocrState.status!=="idle"&&<div className={"licence-scan-status "+(ocrState.status==="error"?"scan-error":ocrState.status==="done"?"scan-done":"")}>
              <div><strong>{ocrState.status==="scanning"?"Reading licence document…":ocrState.status==="done"?"Scan complete":"Scanner needs attention"}</strong><span>{ocrState.status==="scanning"?ocrState.progress+"%":ocrState.status==="done"?(ocrState.confidence===null?"Text extracted. Check every field manually.":"OCR confidence indicator: "+ocrState.confidence+"%. Check every field manually."):(ocrState.message||"You can still enter the details manually.")}</span></div>
              {ocrState.status==="scanning"&&<div className="licence-scan-track"><span style={{width:ocrState.progress+"%"}}/></div>}
              {ocrState.status==="done"&&<details><summary>View scanned text</summary><pre>{ocrState.text||"No text was detected."}</pre></details>}
            </div>}
          </div>
          <div className="licence-privacy-note"><Icon name="shield" size={17}/><span>Your document is stored privately and visible only to your business account and authorised Pharma Connect administrators.</span></div>
          <button type="submit" className="btn btn-primary" disabled={busy||!licenceFile}>{busy?"Submitting…":"Submit licence for verification"} <Icon name="arrow" size={15}/></button>
        </form>
        {licenceHistory.length>1&&<section className="panel"><h3>Previous submissions</h3><div className="simple-list">{licenceHistory.slice(1).map(record=><div className="list-row" key={record.id}><div className="list-main"><strong>{record.licence_number} · Form {record.licence_form}</strong><small>{record.document_name} · {new Date(record.submitted_at).toLocaleDateString("en-IN")}</small></div><Status value={record.status}/></div>)}</div></section>}
      </section>}

      {tab==="orders"&&<section className="page-content">
        <div className="section-heading"><div><h2>{t("myOrders")}</h2><p>Follow each supplier order from confirmation to delivery.</p></div></div>
        {orders.length===0?<Empty text={t("noOrders")}/>:<div className="orders-grid">{orders.map((order)=><div className="order-card" key={order.id}><div className="quote-card-head"><div><strong>{order.order_number}</strong><small>{user.role==="supplier"?order.retailer_business:order.supplier_business}</small></div><Status value={order.status}/></div><div className="order-total"><span>{t("total")}</span><strong>{money(order.total_amount)}</strong></div><div className="order-items">{(order.items||[]).map((item,index)=><small key={index}>{item.productName} · {item.quantity} × {money(item.unitPrice)}</small>)}</div>
          {user.role==="supplier"&&<div className="order-actions"><button type="button" className="btn btn-outline" disabled={busy||order.status==="preparing"} onClick={()=>updateOrderStatus(order,"preparing")}>{t("preparing")}</button><button type="button" className="btn btn-primary" disabled={busy||!["placed","preparing"].includes(order.status)} onClick={()=>updateOrderStatus(order,"dispatched")}>{t("dispatched")}</button><button type="button" className="btn btn-outline" disabled={busy||!["dispatched","out_for_delivery"].includes(order.status)} onClick={()=>updateOrderStatus(order,"delivered")}>{t("delivered")}</button></div>}
          {user.role==="retailer"&&["dispatched","out_for_delivery","delivered"].includes(order.status)&&<button type="button" className="btn btn-primary btn-full" disabled={busy||order.status==="delivered"} onClick={()=>confirmReceipt(order)}>{t("confirmReceived")}</button>}
           {user.role==="retailer"&&(order.items||[]).length>0&&<button type="button" className="btn btn-outline btn-full reorder-button" disabled={busy} onClick={()=>reorderOrder(order)}><Icon name="order" size={15}/> {t("repeatOrder")}</button>}
        </div>)}</div>}
      </section>}

      {tab==="suppliers"&&user.role==="retailer"&&<section className="page-content"><div className="section-heading"><div><h2>{t("suppliers")}</h2><p>Verified wholesalers on Pharma Connect.</p></div></div>{suppliers.length===0?<Empty text={t("noSuppliers")}/>:<div className="supplier-grid">{suppliers.map((supplier)=><div className="supplier-card" key={supplier.id}><span className="supplier-symbol"><Icon name="store"/></span><strong>{supplier.business_name}</strong><small>{supplier.city}</small><span className="verified"><Icon name="check" size={13}/> Verified</span></div>)}</div>}</section>}

      {tab==="stock"&&user.role==="supplier"&&<section className="page-content">
        <div className="section-heading"><div><h2>{t("stock")}</h2><p>Keep your available quantities and prices up to date.</p></div></div>
        {!pending?<><div className="panel"><h3>{t("stock")}</h3><Field label={t("productName")}><select value={stockForm.medicineId} onChange={(e)=>setStockForm({...stockForm,medicineId:e.target.value})}><option value="">Choose medicine</option>{medicines.map((medicine)=><option key={medicine.id} value={medicine.id}>{medicine.product_name} · {medicine.strength} · {medicine.pack_size}</option>)}</select></Field>
          <div className="form-grid"><Field label={t("available")}><input type="number" min="0" value={stockForm.availableQty} onChange={(e)=>setStockForm({...stockForm,availableQty:e.target.value})}/></Field><Field label={t("price")}><input type="number" min="0" step="0.01" value={stockForm.unitPrice} onChange={(e)=>setStockForm({...stockForm,unitPrice:e.target.value})}/></Field></div>
          <div className="form-grid"><Field label="Batch number"><input value={stockForm.batchNumber} onChange={(e)=>setStockForm({...stockForm,batchNumber:e.target.value})}/></Field><Field label="Expiry date"><input type="date" value={stockForm.expiryDate} onChange={(e)=>setStockForm({...stockForm,expiryDate:e.target.value})}/></Field></div>
          <button type="button" className="btn btn-primary" disabled={busy||!stockForm.medicineId} onClick={addStock}>{t("save")}</button>
        </div><div className="inventory-health">
            <div className="inventory-health-heading"><div><span className="eyebrow">{t("inventoryHealth")}</span><strong>{inventory.length} stock lines</strong></div><button type="button" className="btn btn-outline btn-small" disabled={!inventory.length} onClick={exportInventoryCsv}><Icon name="box" size={14}/> {t("downloadCsv")}</button></div>
            <div className="inventory-health-metrics"><button type="button" className={"inventory-health-metric "+(stockFilter==="low"?"active":"")} onClick={()=>setStockFilter(stockFilter==="low"?"all":"low")}><strong>{inventorySummary.lowStock}</strong><span>{t("lowStock")}</span></button><button type="button" className={"inventory-health-metric warning "+(stockFilter==="expiring"?"active":"")} onClick={()=>setStockFilter(stockFilter==="expiring"?"all":"expiring")}><strong>{inventorySummary.expiring}</strong><span>{t("expiringSoon")}</span></button><button type="button" className={"inventory-health-metric danger "+(stockFilter==="expired"?"active":"")} onClick={()=>setStockFilter(stockFilter==="expired"?"all":"expired")}><strong>{inventorySummary.expired}</strong><span>{t("expired")}</span></button></div>
            <div className="inventory-toolbar"><input aria-label={t("search")} value={stockSearch} onChange={(event)=>setStockSearch(event.target.value)} placeholder={t("search")+" medicine, batch…"}/><div className="inventory-filters"><button type="button" className={stockFilter==="all"?"active":""} onClick={()=>setStockFilter("all")}>{t("allStock")}</button><button type="button" className={stockFilter==="low"?"active":""} onClick={()=>setStockFilter("low")}>{t("lowStock")}</button><button type="button" className={stockFilter==="expiring"?"active":""} onClick={()=>setStockFilter("expiring")}>{t("expiringSoon")}</button><button type="button" className={stockFilter==="expired"?"active":""} onClick={()=>setStockFilter("expired")}>{t("expired")}</button></div></div>
            {filteredInventory.length===0?<Empty text="No stock lines match this filter."/>:<div className="inventory-stock-list">{filteredInventory.map((item)=>{const flags=getInventoryFlags(item);return <article className="inventory-stock-row" key={item.id}><span className="list-icon"><Icon name="box"/></span><div className="inventory-stock-main"><strong>{item.product_name}</strong><small>{[item.brand_name,item.strength,item.pack_size].filter(Boolean).join(" · ")} · Batch {item.batch_number||"—"}</small><span>{item.available_qty} {t("available")} · Min. order {item.min_order_qty||1} · {money(item.unit_price)}</span></div><div className="inventory-stock-expiry"><Status value={flags.status}/><small>{item.expiry_date||"Expiry not entered"}{flags.daysToExpiry!==null&&flags.daysToExpiry>=0?" · "+flags.daysToExpiry+" "+t("daysLeft"):""}</small></div></article>})}</div>}
          </div></>:<Empty text={t("pendingNotice")}/>}
      </section>}


      {tab==="verification"&&user.role==="admin"&&<section className="page-content licence-admin-page">
        <div className="section-heading"><div><h2>Drug licence verification centre</h2><p>Check the licensing authority's record before approving a business. No live government API is connected in this release.</p></div><span className="quantity-pill">{adminLicenceSubmissions.filter(item=>["submitted","under_review","needs_correction"].includes(item.status)).length} to review</span></div>
        <div className="licence-authority-links">
          <a href="https://upfsda.org/" target="_blank" rel="noreferrer">Open UP FSDA portal <Icon name="arrow" size={13}/></a>
          <a href="https://fsdaup.gov.in/OnlineLicensing/FrmThirdPartyVarification.aspx" target="_blank" rel="noreferrer">Open UP FSDA third-party lookup <Icon name="arrow" size={13}/></a>
          <a href="https://statedrugs.gov.in/SFDA/Homepage" target="_blank" rel="noreferrer">Open ONDLS licence search <Icon name="arrow" size={13}/></a>
        </div>
        {businessesNeedingSubmission.length>0&&<section className="panel"><div className="panel-title"><div><h3>Waiting for document upload</h3><p>These businesses have not submitted a licence document yet.</p></div><Status value="pending"/></div><div className="simple-list">{businessesNeedingSubmission.map(target=><div className="list-row" key={target.id}><div className="list-main"><strong>{target.business_name||target.full_name}</strong><small>{target.role} · {target.city} · {target.email} · licence number: {target.drug_license_number||"not provided"}</small></div><Status value={target.status}/></div>)}</div></section>}
        {adminLicenceSubmissions.length===0?<Empty text="No drug licence documents have been submitted yet."/>:<div className="licence-review-list">{adminLicenceSubmissions.map(submission=>{
          const draft=reviewDrafts[submission.id]||{};
          const matches=getLicenceComparisons(submission,draft);
          const coreMatches=matches[0].matched&&matches[1].matched;
          const hasEvidence=!!evidenceFiles[submission.id]||!!submission.verification_evidence_name;
          return <article className="panel licence-review-card" key={submission.id}>
            <div className="licence-review-head"><div><span className="eyebrow">{submission.role==="supplier"?"WHOLESALER":"MEDICAL STORE"} · {submission.city||"Uttar Pradesh"}</span><h3>{submission.business_name||submission.full_name}</h3><small>{submission.full_name} · {submission.email}</small></div><Status value={submission.status}/></div>
            <div className="licence-summary-grid">
              <div><small>Licence number</small><strong>{submission.licence_number}</strong></div>
              <div><small>Licence type</small><strong>Form {submission.licence_form}</strong></div>
              <div><small>Licence holder</small><strong>{submission.licence_holder_name}</strong></div>
            </div>
            <div className="licence-address"><strong>Licensed premises</strong><span>{submission.premises_address}</span>{submission.competent_person_name&&<small>Competent person / pharmacist: {submission.competent_person_name}</small>}</div>
            <div className="licence-document-row"><span><Icon name="clipboard" size={16}/><span><strong>{submission.document_name}</strong><small>Uploaded {new Date(submission.submitted_at).toLocaleString("en-IN")} · SHA-256 {submission.document_sha256}</small></span></span><a className="btn btn-outline btn-small" href={"/api/licence/submissions/"+submission.id+"/document"} target="_blank" rel="noreferrer">Open document <Icon name="arrow" size={13}/></a></div>
            <div className="licence-verification-tools">
              <button type="button" className="btn btn-outline btn-small" onClick={()=>copyText(submission.licence_number+"\nForm "+submission.licence_form+"\n"+(submission.business_name||submission.full_name)+"\n"+submission.premises_address)}>Copy search details</button>
              <span>Use these details in the official portal. Portal results are not fetched automatically.</span>
            </div>
            <div className="licence-review-fields">
              <Field label="Official verification source"><select value={draft.source||"up_fsda_directory"} onChange={e=>updateReviewDraft(submission.id,"source",e.target.value)}><option value="up_fsda_directory">UP FSDA directory</option><option value="ondls">ONDLS</option><option value="authority_confirmation">Licensing authority confirmation</option></select></Field>
              <Field label="Official record reference / URL"><input value={draft.reference||submission.verification_reference||""} onChange={e=>updateReviewDraft(submission.id,"reference",e.target.value)} placeholder="Paste official record URL or reference number"/></Field>
              <Field label="Official licence number"><input value={draft.officialLicenceNumber??submission.official_licence_number??""} onChange={e=>updateReviewDraft(submission.id,"officialLicenceNumber",e.target.value)} placeholder="Copy the number shown on official portal"/></Field>
              <Field label="Official licence form"><select value={draft.officialLicenceForm??submission.official_licence_form??""} onChange={e=>updateReviewDraft(submission.id,"officialLicenceForm",e.target.value)}><option value="">Select official form</option><option value="20">Form 20</option><option value="21">Form 21</option><option value="20B">Form 20B</option><option value="21B">Form 21B</option></select></Field>
              <Field label="Official licence holder / firm"><input value={draft.officialHolderName??submission.official_holder_name??""} onChange={e=>updateReviewDraft(submission.id,"officialHolderName",e.target.value)} placeholder="Name displayed by the authority"/></Field>
              <Field label="Official licensed premises address"><input value={draft.officialPremisesAddress??submission.official_premises_address??""} onChange={e=>updateReviewDraft(submission.id,"officialPremisesAddress",e.target.value)} placeholder="Address displayed by the authority"/></Field>
              <Field label="Official licence validity date (optional)"><input type="date" value={draft.licenceValidUntil??(submission.licence_valid_until?String(submission.licence_valid_until).slice(0,10):"")} onChange={e=>updateReviewDraft(submission.id,"licenceValidUntil",e.target.value)}/></Field>
              <Field label="Next re-check reminder date (optional)"><input type="date" value={draft.verificationRecheckOn??(submission.verification_recheck_on?String(submission.verification_recheck_on).slice(0,10):"")} onChange={e=>updateReviewDraft(submission.id,"verificationRecheckOn",e.target.value)}/></Field>
              <Field label="Review notes"><textarea rows="2" value={draft.notes||submission.verification_notes||""} onChange={e=>updateReviewDraft(submission.id,"notes",e.target.value)} placeholder="Record details checked, and explain any spelling or address variation"/></Field>
            </div>
            <div className="licence-match-panel">
              <div><strong>Automatic field comparison</strong><small>Licence number and form must match exactly. Name/address hints help spot differences, but do not decide authenticity.</small></div>
              <div className="licence-match-grid">{matches.map(match=><div className={"licence-match-item "+(match.matched?"match-ok":match.entered?"match-alert":"match-empty")} key={match.label}><span>{match.label}</span><strong>{match.matched?"Match":match.entered?"Check difference":"Awaiting official value"}</strong></div>)}</div>
            </div>
            <div className="licence-evidence-box">
              <div><strong>Official verification evidence</strong><small>Attach a portal screenshot or downloaded PDF. Private to administrators.</small></div>
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setEvidenceFiles(old=>({...old,[submission.id]:e.target.files?.[0]||null}))}/>
              {evidenceFiles[submission.id]&&<span>{evidenceFiles[submission.id].name} · {(evidenceFiles[submission.id].size/1024/1024).toFixed(2)} MB (not saved yet)</span>}
              {!evidenceFiles[submission.id]&&submission.verification_evidence_name&&<a href={"/api/admin/licence-submissions/"+submission.id+"/evidence"} target="_blank" rel="noreferrer">Open saved evidence: {submission.verification_evidence_name}</a>}
              {!hasEvidence&&<small className="licence-evidence-warning">Required before verification and account activation.</small>}
            </div>
            <label className="licence-attestation"><input type="checkbox" checked={!!draft.sourceChecked} onChange={e=>updateReviewDraft(submission.id,"sourceChecked",e.target.checked)}/><span>I personally checked the selected official source. I confirm the official record details and submitted licence belong to this business.</span></label>
            <div className="licence-review-actions">
              <button type="button" className="btn btn-outline btn-small" disabled={busy} onClick={()=>reviewLicence(submission,"under_review")}>Mark under review</button>
              <button type="button" className="btn btn-outline btn-small" disabled={busy} onClick={()=>reviewLicence(submission,"needs_correction")}>Needs correction</button>
              <button type="button" className="btn btn-outline btn-small licence-reject" disabled={busy} onClick={()=>reviewLicence(submission,"rejected")}>Reject</button>
              <button type="button" className="btn btn-primary btn-small" disabled={busy||!draft.sourceChecked||!(draft.reference||submission.verification_reference||"").trim()||!(draft.notes||submission.verification_notes||"").trim()||!coreMatches||!hasEvidence||!(draft.officialHolderName||submission.official_holder_name||"").trim()||!(draft.officialPremisesAddress||submission.official_premises_address||"").trim()} onClick={()=>reviewLicence(submission,"verified")}><Icon name="shield" size={14}/> Verify and activate</button>
            </div>
            {(submission.events||[]).length>0&&<details className="licence-audit"><summary>View audit history ({submission.events.length})</summary><div>{submission.events.map(event=><p key={event.id}><strong>{String(event.event_type).replaceAll("_"," ")}</strong> · {new Date(event.created_at).toLocaleString("en-IN")}<br/><small>{event.notes||event.reference||"No additional note"}</small></p>)}</div></details>}
          </article>;
        })}</div>}
      </section>}

      {tab==="catalogue"&&user.role==="admin"&&<section className="page-content"><div className="section-heading"><div><h2>{t("catalogue")}</h2><p>Add exact medicine identities for retailer search.</p></div></div><div className="panel"><div className="form-grid"><Field label={t("productName")}><input required value={medicineForm.productName} onChange={(e)=>setMedicineForm({...medicineForm,productName:e.target.value})}/></Field><Field label="Brand name"><input value={medicineForm.brandName} onChange={(e)=>setMedicineForm({...medicineForm,brandName:e.target.value})}/></Field><Field label="Salt / composition"><input value={medicineForm.salt} onChange={(e)=>setMedicineForm({...medicineForm,salt:e.target.value})}/></Field><Field label={t("strength")}><input required value={medicineForm.strength} onChange={(e)=>setMedicineForm({...medicineForm,strength:e.target.value})}/></Field><Field label={t("dosageForm")}><input required value={medicineForm.dosageForm} onChange={(e)=>setMedicineForm({...medicineForm,dosageForm:e.target.value})}/></Field><Field label={t("packSize")}><input required value={medicineForm.packSize} onChange={(e)=>setMedicineForm({...medicineForm,packSize:e.target.value})}/></Field><Field label={t("manufacturer")}><input value={medicineForm.manufacturer} onChange={(e)=>setMedicineForm({...medicineForm,manufacturer:e.target.value})}/></Field></div><button type="button" className="btn btn-primary" disabled={busy} onClick={addMedicine}>{t("addMedicine")}</button></div></section>}

      <footer className="app-footer">Pharma Connect <span>·</span> One Platform. Multiple Suppliers. Easy Ordering.</footer>
    </main>
    <nav className="mobile-nav">{nav.map(([id,icon,key])=><button type="button" key={id} className={tab===id?"active":""} onClick={()=>{setTab(id);setSelectedRequest(null);}}><Icon name={icon} size={19}/><span>{t(key)}</span></button>)}<button type="button" onClick={logout}><Icon name="logout" size={18}/><span>{t("logout")}</span></button></nav>
  </div>;
}
