import React,{useEffect,useMemo,useState} from "react";
import {languages,translate} from "./i18n.js";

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
  const [inventory,setInventory]=useState([]);
  const [selectedRequest,setSelectedRequest]=useState(null);
  const [requestItems,setRequestItems]=useState([]);
  const [quotations,setQuotations]=useState([]);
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
      const [o,r,d]=await Promise.all([api("/api/overview"),api("/api/requests"),api("/api/orders")]);
      setOverview(o); setRequests(r.requests||[]); setOrders(d.orders||[]);
      if(user.role==="retailer") {
        const s=await api("/api/suppliers"); setSuppliers(s.suppliers||[]);
      }
      if(user.role==="supplier") {
        const [i,m]=await Promise.all([api("/api/inventory"),api("/api/medicines")]);
        setInventory(i.inventory||[]); setMedicines(m.medicines||[]);
      }
      if(user.role==="admin") {
        const u=await api("/api/admin/users"); setUsers(u.users||[]);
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
    setUser(null); setRequests([]); setOrders([]); setCart([]); setTab("dashboard"); setNotice("");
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
    setSelectedRequest(request); setError(""); setQuotations([]); setRequestItems([]);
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

  async function allocateQuote(quote) {
    const items=quote.items.filter((item)=>Number(item.quantityAvailable)>0).map((item)=>({
      requestItemId:item.requestItemId,
      quantity:Math.min(Number(item.quantityAvailable),Number(requestItems.find((r)=>r.request_item_id===item.requestItemId)?.quantity||0))
    })).filter((item)=>item.quantity>0);
    if(!items.length) return setError("This supplier has no available quantities for the request.");
    setBusy(true); setError("");
    try {
      await api("/api/requests/"+selectedRequest.id+"/allocate",{method:"POST",body:JSON.stringify({allocations:[{quotationId:quote.id,items}]})});
      setNotice("Supplier order created. You can allocate the remaining medicines to another supplier."); setSelectedRequest(null); await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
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
    if(user?.role==="retailer") return [["dashboard","home","dashboard"],["order","plus","orderMedicines"],["requests","list","myRequests"],["orders","box","myOrders"],["suppliers","store","suppliers"]];
    if(user?.role==="supplier") return [["dashboard","home","dashboard"],["requests","list","newRequests"],["stock","box","stock"],["orders","truck","myOrders"]];
    return [["dashboard","home","dashboard"],["verification","shield","verification"],["catalogue","plus","catalogue"],["orders","list","myOrders"]];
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
        <div className="top-actions">{languagePicker}<button type="button" className="icon-btn" title={t("logout")} onClick={logout}><Icon name="logout"/></button></div>
      </header>
      {pending&&<div className="alert alert-pending"><Icon name="shield"/><span>{t("pendingNotice")}</span></div>}
      {notice&&<div className="alert alert-success"><Icon name="check"/><span>{notice}</span><button type="button" className="alert-close" onClick={()=>setNotice("")}><Icon name="close" size={15}/></button></div>}
      {error&&<div className="alert alert-error"><span>{error}</span><button type="button" className="alert-close" onClick={()=>setError("")}><Icon name="close" size={15}/></button></div>}

      {tab==="dashboard"&&<section className={"page-content identity-dashboard dashboard-"+user.role}>
        <div className={"identity-banner banner-"+user.role}>
          <div className="identity-banner-copy">
            <span className="identity-eyebrow"><span className="identity-live-dot"></span>{user.role==="retailer"?"YOUR STORE · PROCUREMENT DESK":user.role==="supplier"?"YOUR BUSINESS · SUPPLY DESK":"PHARMA CONNECT · NETWORK CONTROL"}</span>
            <h2>{user.role==="retailer"?"Medicine buying, made simpler.":user.role==="supplier"?"Your supply desk, at a glance.":"A clearer view of the network."}</h2>
            <p>{user.role==="retailer"?"Good to see you, "+user.fullName.split(" ")[0]+". Build one medicine list and let verified local suppliers respond.":user.role==="supplier"?"Welcome, "+user.fullName.split(" ")[0]+". Review local demand, quote with confidence and keep dispatch moving.":"Welcome, "+user.fullName.split(" ")[0]+". Keep business verification and marketplace activity organized."}</p>
            <div className="identity-actions">
              {user.role==="retailer"?<><button type="button" className="identity-primary" onClick={()=>setTab("order")}><Icon name="plus" size={16}/> Start a medicine order</button><button type="button" className="identity-secondary" onClick={()=>setTab("requests")}>Compare supplier quotes <Icon name="arrow" size={14}/></button></>:user.role==="supplier"?<><button type="button" className="identity-primary" onClick={()=>setTab("requests")}>Open request desk <Icon name="arrow" size={14}/></button><button type="button" className="identity-secondary" onClick={()=>setTab("stock")}>Manage stock <Icon name="box" size={15}/></button></>:<><button type="button" className="identity-primary" onClick={()=>setTab("verification")}>Review businesses <Icon name="arrow" size={14}/></button><button type="button" className="identity-secondary" onClick={()=>setTab("catalogue")}>Open medicine catalogue <Icon name="plus" size={14}/></button></>}
            </div>
          </div>
          <div className="identity-art-wrap">
            <DashboardArt role={user.role}/>
            <span className="identity-art-chip chip-top">{user.role==="retailer"?<><Icon name="store" size={13}/> Local suppliers</>:user.role==="supplier"?<><Icon name="package" size={13}/> Stock & quotes</>:<><Icon name="shield" size={13}/> Business checks</>}</span>
            <span className="identity-art-chip chip-bottom">{user.role==="retailer"?"One list. Better choices.":user.role==="supplier"?"Demand in one place.":"One network. Clear controls."}</span>
          </div>
          <span className="identity-index">PC / {user.role==="retailer"?"01":user.role==="supplier"?"02":"03"}</span>
        </div>

        <div className="identity-metrics">
          {(user.role==="retailer"?[[t("myRequests"),overview.openRequests||0,"list","Open purchase requests"],[t("activeOrders"),overview.activeOrders||0,"truck","Orders in progress"],[t("verifiedSuppliers"),overview.verifiedSuppliers||0,"store","Available verified suppliers"]]:user.role==="supplier"?[[t("newRequests"),overview.newRequests||0,"list","Retailer requirements"],[t("requests"),overview.quotations||0,"clipboard","Quotes submitted"],[t("activeOrders"),overview.activeOrders||0,"truck","Orders to fulfil"]]:[[t("pendingBusinesses"),overview.pendingBusinesses||0,"shield","Waiting for review"],[t("requests"),overview.requests||0,"list","Purchase requests"],[t("myOrders"),overview.orders||0,"box","Orders on platform"]]).map(([label,value,icon,caption],index)=><div className={"identity-metric metric-"+index} key={label}><span className="metric-icon"><Icon name={icon} size={18}/></span><span className="metric-copy"><small>{label}</small><strong>{value}</strong><em>{caption}</em></span><span className="metric-index">0{index+1}</span></div>)}
        </div>

        <div className="identity-content-grid">
          <section className="identity-main-card">
            <div className="identity-card-head">
              <div><span className="identity-section-label">{user.role==="retailer"?"PURCHASE ACTIVITY":user.role==="supplier"?"INCOMING DEMAND":"ONBOARDING QUEUE"}</span><h3>{user.role==="retailer"?"Your recent orders":user.role==="supplier"?"Requests from medical stores":"Businesses to review"}</h3><p>{user.role==="retailer"?"Track orders placed with your selected suppliers.":user.role==="supplier"?"Open a request to prepare and send your quotation.":"Check submitted business details before enabling access."}</p></div>
              <button type="button" className="identity-view-all" onClick={()=>setTab(user.role==="retailer"?"orders":user.role==="supplier"?"requests":"verification")}>View all <Icon name="arrow" size={14}/></button>
            </div>
            <div className="identity-feed">
              {user.role==="retailer"&&(orders.length===0?<Empty text={t("noOrders")}/>:orders.slice(0,5).map((item,index)=><div className="identity-feed-row" key={item.id}><span className="feed-number">0{index+1}</span><span className="feed-symbol"><Icon name="box" size={17}/></span><div className="identity-feed-main"><strong>{item.order_number}</strong><small>{item.supplier_business||"Supplier order"} · {money(item.total_amount)}</small></div><Status value={item.status}/></div>))}
              {user.role==="supplier"&&(requests.length===0?<Empty text={t("noRequests")}/>:requests.slice(0,5).map((item,index)=><button type="button" className="identity-feed-row identity-feed-button" key={item.id} onClick={()=>{setTab("requests");openRequest(item);}}><span className="feed-number">0{index+1}</span><span className="feed-symbol"><Icon name="clipboard" size={17}/></span><span className="identity-feed-main"><strong>{item.request_number}</strong><small>{item.retailer_business||item.retailer_name||"Medical store"} · {item.item_count||0} items</small></span><Status value={item.status}/><Icon name="arrow" size={14}/></button>))}
              {user.role==="admin"&&(users.filter((item)=>item.status==="pending_verification").length===0?<Empty text="No businesses are waiting for review."/>:users.filter((item)=>item.status==="pending_verification").slice(0,5).map((item,index)=><div className="identity-feed-row" key={item.id}><span className="feed-number">0{index+1}</span><span className="feed-symbol"><Icon name={item.role==="supplier"?"store":"users"} size={17}/></span><div className="identity-feed-main"><strong>{item.business_name||item.full_name}</strong><small>{item.role==="supplier"?"Wholesaler":"Medical store"} · {item.city} · {item.drug_license_number||"Licence not entered"}</small></div><Status value={item.status}/><button type="button" className="identity-review-button" onClick={()=>setTab("verification")}>Review</button></div>))}
            </div>
          </section>

          <aside className="identity-side-column">
            {user.role==="retailer"&&<>
              <section className="identity-side-card purchase-card"><span className="identity-section-label">YOUR BUYING DESK</span><h3>What do you need today?</h3><p>Add multiple medicines to one list. Suppliers can respond with what they can actually provide.</p><button type="button" className="identity-wide-action" onClick={()=>setTab("order")}>Create medicine list <Icon name="arrow" size={15}/></button><div className="identity-side-meta"><span>Medicines in current list</span><strong>{cart.length}</strong></div></section>
              <section className="identity-side-card network-card"><div className="network-card-top"><span className="network-orb"><Icon name="store" size={19}/></span><span className="network-count">{overview.verifiedSuppliers||0}</span></div><h3>Verified supplier network</h3><p>Wholesalers available to receive relevant medicine requests in your service area.</p><button type="button" className="identity-text-action" onClick={()=>setTab("suppliers")}>See my suppliers <Icon name="arrow" size={14}/></button></section>
            </>}
            {user.role==="supplier"&&<>
              <section className="identity-side-card stock-card"><span className="identity-section-label">INVENTORY SNAPSHOT</span><div className="stock-number">{inventory.length}<span>listed stock items</span></div><p>Keep quantities, prices, batches and expiry details current for better quotations.</p><button type="button" className="identity-wide-action" onClick={()=>setTab("stock")}>Update stock <Icon name="arrow" size={15}/></button></section>
              <section className="identity-side-card delivery-card"><span className="delivery-icon"><Icon name="truck" size={19}/></span><h3>Fulfilment comes next</h3><p>Confirmed supplier orders appear in your delivery list. Update each order as it moves.</p><button type="button" className="identity-text-action" onClick={()=>setTab("orders")}>Open delivery list <Icon name="arrow" size={14}/></button></section>
            </>}
            {user.role==="admin"&&<>
              <section className="identity-side-card network-card admin-network"><span className="identity-section-label">NETWORK SNAPSHOT</span><div className="admin-total">{users.length}<small>business accounts</small></div><div className="admin-mini-stats"><span><b>{users.filter((item)=>item.role==="retailer").length}</b><small>Medical stores</small></span><span><b>{users.filter((item)=>item.role==="supplier").length}</b><small>Wholesalers</small></span></div></section>
              <section className="identity-side-card admin-guard"><span className="delivery-icon"><Icon name="shield" size={19}/></span><h3>Licence-first onboarding</h3><p>Only approve a business after its submitted details and applicable licence have been checked.</p><button type="button" className="identity-text-action" onClick={()=>setTab("verification")}>Open verification <Icon name="arrow" size={14}/></button></section>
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
          </div>:user.role==="retailer"?<div className="quote-list"><h3>{t("compare")}</h3>{quotations.length===0?<Empty text={t("noQuotes")}/>:quotations.map((quote)=><div className="quote-card" key={quote.id}><div className="quote-card-head"><div><strong>{quote.business_name}</strong><small>{quote.city} · {quote.eta_text||t("delivery")}</small></div><strong>{money(quote.landedTotal)}</strong></div><div className="quote-items">{quote.items.map((item,index)=><span key={index}>{item.quantityAvailable} {t("available")} · {money(item.unitPrice)}</span>)}</div><button type="button" className="btn btn-outline" disabled={busy} onClick={()=>allocateQuote(quote)}>{t("selectSupplier")}</button></div>)}</div>:null}
        </div>:requests.length===0?<Empty text={t("noRequests")}/>:<div className="simple-list">{requests.map((request)=><button type="button" className="list-row list-button" key={request.id} onClick={()=>openRequest(request)}><span className="list-icon"><Icon name="list"/></span><span className="list-main"><strong>{request.request_number}</strong><small>{user.role==="supplier"?(request.retailer_business||request.retailer_name):new Date(request.created_at).toLocaleString()}</small></span><span className="quantity-pill">{request.item_count} items</span><Status value={request.status}/><Icon name="arrow" size={15}/></button>)}</div>}
      </section>}

      {tab==="orders"&&<section className="page-content">
        <div className="section-heading"><div><h2>{t("myOrders")}</h2><p>Follow each supplier order from confirmation to delivery.</p></div></div>
        {orders.length===0?<Empty text={t("noOrders")}/>:<div className="orders-grid">{orders.map((order)=><div className="order-card" key={order.id}><div className="quote-card-head"><div><strong>{order.order_number}</strong><small>{user.role==="supplier"?order.retailer_business:order.supplier_business}</small></div><Status value={order.status}/></div><div className="order-total"><span>{t("total")}</span><strong>{money(order.total_amount)}</strong></div><div className="order-items">{(order.items||[]).map((item,index)=><small key={index}>{item.productName} · {item.quantity} × {money(item.unitPrice)}</small>)}</div>
          {user.role==="supplier"&&<div className="order-actions"><button type="button" className="btn btn-outline" disabled={busy||order.status==="preparing"} onClick={()=>updateOrderStatus(order,"preparing")}>{t("preparing")}</button><button type="button" className="btn btn-primary" disabled={busy||!["placed","preparing"].includes(order.status)} onClick={()=>updateOrderStatus(order,"dispatched")}>{t("dispatched")}</button><button type="button" className="btn btn-outline" disabled={busy||!["dispatched","out_for_delivery"].includes(order.status)} onClick={()=>updateOrderStatus(order,"delivered")}>{t("delivered")}</button></div>}
          {user.role==="retailer"&&["dispatched","out_for_delivery","delivered"].includes(order.status)&&<button type="button" className="btn btn-primary btn-full" disabled={busy||order.status==="delivered"} onClick={()=>confirmReceipt(order)}>{t("confirmReceived")}</button>}
        </div>)}</div>}
      </section>}

      {tab==="suppliers"&&user.role==="retailer"&&<section className="page-content"><div className="section-heading"><div><h2>{t("suppliers")}</h2><p>Verified wholesalers on Pharma Connect.</p></div></div>{suppliers.length===0?<Empty text={t("noSuppliers")}/>:<div className="supplier-grid">{suppliers.map((supplier)=><div className="supplier-card" key={supplier.id}><span className="supplier-symbol"><Icon name="store"/></span><strong>{supplier.business_name}</strong><small>{supplier.city}</small><span className="verified"><Icon name="check" size={13}/> Verified</span></div>)}</div>}</section>}

      {tab==="stock"&&user.role==="supplier"&&<section className="page-content">
        <div className="section-heading"><div><h2>{t("stock")}</h2><p>Keep your available quantities and prices up to date.</p></div></div>
        {!pending?<><div className="panel"><h3>{t("stock")}</h3><Field label={t("productName")}><select value={stockForm.medicineId} onChange={(e)=>setStockForm({...stockForm,medicineId:e.target.value})}><option value="">Choose medicine</option>{medicines.map((medicine)=><option key={medicine.id} value={medicine.id}>{medicine.product_name} · {medicine.strength} · {medicine.pack_size}</option>)}</select></Field>
          <div className="form-grid"><Field label={t("available")}><input type="number" min="0" value={stockForm.availableQty} onChange={(e)=>setStockForm({...stockForm,availableQty:e.target.value})}/></Field><Field label={t("price")}><input type="number" min="0" step="0.01" value={stockForm.unitPrice} onChange={(e)=>setStockForm({...stockForm,unitPrice:e.target.value})}/></Field></div>
          <div className="form-grid"><Field label="Batch number"><input value={stockForm.batchNumber} onChange={(e)=>setStockForm({...stockForm,batchNumber:e.target.value})}/></Field><Field label="Expiry date"><input type="date" value={stockForm.expiryDate} onChange={(e)=>setStockForm({...stockForm,expiryDate:e.target.value})}/></Field></div>
          <button type="button" className="btn btn-primary" disabled={busy||!stockForm.medicineId} onClick={addStock}>{t("save")}</button>
        </div><div className="simple-list">{inventory.map((item)=><div className="list-row" key={item.id}><span className="list-icon"><Icon name="box"/></span><div className="list-main"><strong>{item.product_name}</strong><small>{item.available_qty} {t("available")} · {money(item.unit_price)}</small></div><small>{item.expiry_date||"Expiry not entered"}</small></div>)}</div></>:<Empty text={t("pendingNotice")}/>}
      </section>}

      {tab==="verification"&&user.role==="admin"&&<section className="page-content"><div className="section-heading"><div><h2>{t("verification")}</h2><p>Review business accounts before enabling orders.</p></div></div>{users.length===0?<Empty text="No business accounts yet."/>:<div className="simple-list">{users.map((target)=><div className="list-row admin-row" key={target.id}><span className="list-icon"><Icon name={target.role==="supplier"?"store":"users"}/></span><div className="list-main"><strong>{target.business_name||target.full_name}</strong><small>{target.role} · {target.city} · {target.email} · licence: {target.drug_license_number||"not provided"}</small></div><Status value={target.status}/><button type="button" className="btn btn-primary btn-small" disabled={busy||target.status==="active"||!target.drug_license_number} onClick={()=>verifyUser(target,"active")}>{t("approve")}</button><button type="button" className="btn btn-outline btn-small" disabled={busy||target.status==="pending_verification"} onClick={()=>verifyUser(target,"pending_verification")}>{t("cancel")}</button></div>)}</div>}</section>}

      {tab==="catalogue"&&user.role==="admin"&&<section className="page-content"><div className="section-heading"><div><h2>{t("catalogue")}</h2><p>Add exact medicine identities for retailer search.</p></div></div><div className="panel"><div className="form-grid"><Field label={t("productName")}><input required value={medicineForm.productName} onChange={(e)=>setMedicineForm({...medicineForm,productName:e.target.value})}/></Field><Field label="Brand name"><input value={medicineForm.brandName} onChange={(e)=>setMedicineForm({...medicineForm,brandName:e.target.value})}/></Field><Field label="Salt / composition"><input value={medicineForm.salt} onChange={(e)=>setMedicineForm({...medicineForm,salt:e.target.value})}/></Field><Field label={t("strength")}><input required value={medicineForm.strength} onChange={(e)=>setMedicineForm({...medicineForm,strength:e.target.value})}/></Field><Field label={t("dosageForm")}><input required value={medicineForm.dosageForm} onChange={(e)=>setMedicineForm({...medicineForm,dosageForm:e.target.value})}/></Field><Field label={t("packSize")}><input required value={medicineForm.packSize} onChange={(e)=>setMedicineForm({...medicineForm,packSize:e.target.value})}/></Field><Field label={t("manufacturer")}><input value={medicineForm.manufacturer} onChange={(e)=>setMedicineForm({...medicineForm,manufacturer:e.target.value})}/></Field></div><button type="button" className="btn btn-primary" disabled={busy} onClick={addMedicine}>{t("addMedicine")}</button></div></section>}

      <footer className="app-footer">Pharma Connect <span>·</span> One Platform. Multiple Suppliers. Easy Ordering.</footer>
    </main>
    <nav className="mobile-nav">{nav.map(([id,icon,key])=><button type="button" key={id} className={tab===id?"active":""} onClick={()=>{setTab(id);setSelectedRequest(null);}}><Icon name={icon} size={19}/><span>{t(key)}</span></button>)}<button type="button" onClick={logout}><Icon name="logout" size={18}/><span>{t("logout")}</span></button></nav>
  </div>;
}
