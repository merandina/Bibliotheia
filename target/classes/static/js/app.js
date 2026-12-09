let currentUser=null, authMode="login", productsCache=[];
const modal=(id)=>bootstrap.Modal.getOrCreateInstance(document.getElementById(id));
function toast(msg){$("#toast").text(msg).addClass("show");setTimeout(()=>$("#toast").removeClass("show"),2600)}
function api(method,url,data){return $.ajax({method,url,contentType:"application/json",data:data?JSON.stringify(data):undefined})}
function handleError(xhr){let msg=xhr.responseJSON?.error||xhr.responseJSON?.message||"Something went wrong. Please try again.";toast(msg)}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function money(v){return "$"+Number(v||0).toFixed(2)}
function applyRoleControls(){
 const isAdmin=currentUser?.role==="ADMIN";
 $("#cartNav").toggle(!isAdmin);
 if(isAdmin)$("#cartCount").text("0");
}
function refreshMe(){return api("GET","/api/users/me").done(r=>{currentUser=r.data;$("#accountBtn").text(currentUser.name.split(" ")[0]);applyRoleControls();}).fail(()=>{currentUser=null;$("#accountBtn").text("Sign in");applyRoleControls()})}
function loadCategories(){api("GET","/api/categories").done(r=>{$("#subCategory").html(r.data.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join(""))})}
function loadProducts(){
 let q={};if($("#typeFilter").val())q.type=$("#typeFilter").val();if($("#searchInput").val())q.search=$("#searchInput").val();
 $.get("/api/products",q).done(r=>{productsCache=r.data;renderProducts()}).fail(handleError)
}
function renderProducts(){
 const grid=$("#productGrid");grid.empty();
 if(!productsCache.length){grid.html('<div class="col-12 text-center py-5 muted">No titles found yet. Our collection is growing.</div>');return}
 productsCache.forEach(p=>{
  let cls=p.type==="PRINT"?"cover-print":p.type==="MERCH"?"cover-merch":"";
  let author=p.author_name?`By ${escapeHtml(p.author_name)}`:"Bibliotheia";
  const physical=p.type!=="EBOOK", configured=p.stock_quantity!==null&&p.stock_quantity!==undefined;
  const canAdd=!physical||(configured&&Number(p.stock_quantity)>0);
  const stockLabel=!physical?"Digital edition":!configured?"Availability not set":Number(p.stock_quantity)===0?"Out of stock":`${p.stock_quantity} in stock`;
  const purchaseAction=currentUser?.role==="ADMIN"?"":`<button class="btn btn-outline-dark" ${canAdd?'':'disabled'} onclick="addCart(${p.id})">${canAdd?'Add':'Unavailable'}</button>`;
  grid.append(`<div class="col-sm-6 col-lg-4"><article class="product-card">
   <div class="book-cover ${cls}">${p.image_url?`<img class="product-image" src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.title)}">`:`<div class="cover-title">${escapeHtml(p.title)}</div>`}</div>
   <div class="product-info"><div class="d-flex justify-content-between"><span class="tag">${escapeHtml(p.type)}</span><span class="product-price">${money(p.price)}</span></div>
    <h3>${escapeHtml(p.title)}</h3><div class="product-meta">${author} · ${escapeHtml(p.category_name||"Literature")}</div><div class="stock-label ${canAdd?'':'stock-unavailable'}">${escapeHtml(stockLabel)}</div>
    <div class="product-actions"><button class="btn btn-dark flex-grow-1" onclick="showDetail(${p.id})">View details</button>${purchaseAction}</div>
   </div></article></div>`)
 })
}
function showDetail(id){
 $.get(`/api/products/${id}`).done(r=>{
  let p=r.data;
  const physical=p.type!=="EBOOK", configured=p.stock_quantity!==null&&p.stock_quantity!==undefined, canAdd=!physical||(configured&&Number(p.stock_quantity)>0);
  const stockLabel=!physical?"Digital edition":!configured?"Availability not set":Number(p.stock_quantity)===0?"Out of stock":`${p.stock_quantity} in stock`;
  const purchaseAction=currentUser?.role==="ADMIN"?"":`<button class="btn btn-dark" ${canAdd?'':'disabled'} onclick="addCart(${p.id})">${canAdd?'Add to cart':'Unavailable'}</button>`;
  $("#detailBody").html(`<div class="row g-4"><div class="col-md-5"><div class="book-cover detail-cover ${p.type==="PRINT"?"cover-print":p.type==="MERCH"?"cover-merch":""}">${p.image_url?`<img class="product-image" src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.title)}">`:`<div class="cover-title">${escapeHtml(p.title)}</div>`}</div></div>
  <div class="col-md-7"><span class="tag">${escapeHtml(p.type)} · ${escapeHtml(p.category_name||"")}</span><h2 class="mt-2">${escapeHtml(p.title)}</h2><p class="small-muted">By ${escapeHtml(p.author_name||"Bibliotheia")}</p><p>${escapeHtml(p.description||"No description provided yet.")}</p><h4>${money(p.price)}</h4><p class="small-muted">★ ${Number(p.average_rating||0).toFixed(1)} (${p.review_count||0} reviews)</p><p class="stock-label ${canAdd?'':'stock-unavailable'}">${escapeHtml(stockLabel)}</p>${purchaseAction}
  <hr><h5>Reader reviews</h5><input id="reviewSearch" class="form-control mb-2" type="search" placeholder="Search reviews by reader or text…"><div id="reviewList">Loading…</div>${currentUser?`<form id="reviewForm" class="mt-3"><label class="form-label">Your rating</label><select class="form-select mb-2" id="reviewRating"><option value="5">5 — Excellent</option><option value="4">4 — Very good</option><option value="3">3 — Good</option><option value="2">2 — Fair</option><option value="1">1 — Poor</option></select><textarea id="reviewComment" class="form-control mb-2" placeholder="Share your thoughts"></textarea><button class="btn btn-outline-dark btn-sm">Post review</button></form>`:"<p class='small-muted'>Sign in to leave a review.</p>"}</div></div>`);
  $.get(`/api/products/${id}/reviews`).done(x=>{
   const reviews=x.data||[];
   $("#reviewList").html(reviews.length?reviews.map(v=>`<div class="review-entry border-bottom py-2"><strong>${escapeHtml(v.user_name)}</strong> · ${"★".repeat(v.rating)}<p class="small-muted mb-0">${escapeHtml(v.comment||"")}</p></div>`).join(""):"<p class='small-muted'>No reviews yet.</p>");
   $('#reviewSearch').on('input',function(){const q=$(this).val().trim().toLowerCase();let visible=0;$('.review-entry').each(function(){const match=!q||$(this).text().toLowerCase().includes(q);$(this).toggle(match);if(match)visible++;});$('#reviewNoMatch').remove();if(q&&visible===0)$('#reviewList').append('<p id="reviewNoMatch" class="small-muted">No matching reviews.</p>');});
  }).fail(handleError);
  $("#reviewForm").on("submit",function(e){e.preventDefault();api("POST",`/api/products/${id}/reviews`,{rating:Number($("#reviewRating").val()),comment:$("#reviewComment").val()}).done(()=>{toast("Review posted.");showDetail(id)}).fail(handleError)});
  modal("detailModal").show()
 }).fail(handleError)
}
function addCart(id){if(currentUser?.role==="ADMIN"){toast("Administrator accounts cannot place customer orders.");return;}if(!currentUser){toast("Sign in as a reader or author to add items to your cart.");openAuth();return;}api("POST","/api/cart/items",{productId:id,quantity:1}).done(()=>{toast("Added to your cart.");updateCartCount()}).fail(handleError)}
function updateCartCount(){if(currentUser?.role==="ADMIN"){$("#cartNav").hide();$("#cartCount").text("0");return;}$("#cartNav").show();if(!currentUser){$("#cartCount").text("0");return}$.get("/api/cart").done(r=>$("#cartCount").text(r.data.items.reduce((a,i)=>a+Number(i.quantity),0))).fail(()=>$("#cartCount").text("0"))}
function showCart(){
 if(currentUser?.role==="ADMIN"){toast("Administrator accounts do not use the customer cart.");return;}
 if(!currentUser){toast("Sign in to use your cart.");modal("authModal").show();return}
 $.get("/api/cart").done(r=>{
  let d=r.data;
  $("#cartBody").html(d.items.length?d.items.map(i=>`<div class="cart-line"><div><strong>${escapeHtml(i.title)}</strong><div class="small-muted">${i.type} · ${i.type==='EBOOK'?'Digital item':`Available stock: ${i.stock_quantity??'Not configured'}`}</div><div class="d-flex align-items-center gap-2 mt-2"><button class="btn btn-sm btn-outline-secondary" ${i.type==='EBOOK'||Number(i.quantity)<=1?'disabled':''} onclick="updateCartQuantity(${i.id},${Number(i.quantity)-1})">−</button><span>Qty ${i.quantity}</span><button class="btn btn-sm btn-outline-secondary" ${i.type==='EBOOK'||i.stock_quantity===null||Number(i.quantity)>=Number(i.stock_quantity)?'disabled':''} onclick="updateCartQuantity(${i.id},${Number(i.quantity)+1})">+</button></div></div><div class="text-end">${money(i.price*i.quantity)}<br><button class="btn btn-link btn-sm text-danger p-0" onclick="removeCart(${i.id})">Remove</button></div></div>`).join("")+`<div class="text-end pt-3"><strong>Total: ${money(d.total)}</strong></div><div class="mt-3"><label class="form-label" for="checkoutShippingAddress">Shipping address</label><textarea id="checkoutShippingAddress" class="form-control" rows="2" maxlength="500" required placeholder="Enter your shipping address"></textarea><div class="form-text">Please provide an address for every order, including e-book orders.</div></div>`:"<p>Your cart is empty.</p>");
  $("#checkoutBtn").prop("disabled",!d.items.length);
  modal("cartModal").show()
 }).fail(handleError)
}
function removeCart(id){api("DELETE",`/api/cart/items/${id}`).done(showCart).fail(handleError);updateCartCount()}
function updateCartQuantity(id,quantity){api('PUT',`/api/cart/items/${id}`,{quantity}).done(()=>{showCart();updateCartCount()}).fail(handleError)}
function openAuth(){authMode="login";renderAuth();modal("authModal").show()}
function renderAuth(){
 $("#authTitle").text(authMode==="login"?"Welcome back":"Create your account");
 $("#authSubmit").text(authMode==="login"?"Sign in":"Create account");
 $("#nameGroup,#roleGroup").toggleClass("d-none",authMode==="login");
 $("#authSwitchText").text(authMode==="login"?"New to Bibliotheia?":"Already have an account?");
 $("#authSwitch").text(authMode==="login"?"Create an account":"Sign in");
 $("#authMessage").addClass("d-none")
}
$("#authSwitch").on("click",e=>{e.preventDefault();authMode=authMode==="login"?"register":"login";renderAuth()});
$("#authForm").on("submit",function(e){
 e.preventDefault();let body={email:$("#authEmail").val(),password:$("#authPassword").val()};
 if(authMode==="register"){body.name=$("#authName").val();body.role=$("#authRole").val()}
 api("POST",authMode==="login"?"/api/auth/login":"/api/auth/register",body).done(r=>{currentUser=r.data;modal("authModal").hide();$("#accountBtn").text(currentUser.name.split(" ")[0]);applyRoleControls();updateCartCount();toast("Welcome, "+currentUser.name+".")}).fail(handleError)
});
$("#accountBtn").on("click",()=>currentUser?showAccount():openAuth());
function showAccount(){
 let actions='';
 if(currentUser.role==="READER"||currentUser.role==="AUTHOR")actions+='<button class="btn btn-outline-dark btn-sm" onclick="showMyOrders()">My orders</button>';
 if(currentUser.role==="AUTHOR")actions+='<button class="btn btn-outline-dark btn-sm" onclick="showSubmissions()">My submissions</button> <button class="btn btn-outline-dark btn-sm" onclick="showEarnings()">My earnings</button>';
 if(currentUser.role==="ADMIN")actions+='<button class="btn btn-outline-dark btn-sm" onclick="showAdmin()">Admin dashboard</button>';
 $("#detailBody").html(`<h3>Hello, ${escapeHtml(currentUser.name)}</h3><p>${escapeHtml(currentUser.email)} · ${currentUser.role}</p><div class="d-flex flex-wrap gap-2">${actions}<button class="btn btn-dark btn-sm" id="logoutBtn">Sign out</button></div>`);
 $("#logoutBtn").on("click",()=>api("POST","/api/auth/logout").done(()=>{currentUser=null;$("#accountBtn").text("Sign in");updateCartCount();modal("detailModal").hide();toast("Signed out.")}));
 modal("detailModal").show()
}
function searchVisibleItems(inputSelector,itemSelector,emptySelector){
 const term=String($(inputSelector).val()||'').trim().toLowerCase();let visible=0;
 $(itemSelector).each(function(){const text=String($(this).attr('data-search')||$(this).attr('data-order-search')||$(this).text()).toLowerCase();const match=!term||text.includes(term);$(this).toggle(match);if(match)visible++;});
 if(emptySelector)$(emptySelector).toggle(!!term&&visible===0);
}
function orderStatusLabel(status){return ({QUEUED_FOR_PRINT:'Queued for printing',PRINTING:'Being printed',SHIPPED:'Shipped',DELIVERED:'Delivered',CANCELLED:'Cancelled'})[status]||status||'No delivery update';}
function itemFulfilmentLabel(item){if(item.type==='EBOOK')return 'Digital item — no physical delivery';return orderStatusLabel(item.print_status||'QUEUED_FOR_PRINT');}
function showMyOrders(){
 $('#detailBody').html('<h3>My orders</h3><p class="small-muted">Your orders and delivery updates, including purchases made with this account.</p><div class="text-muted">Loading your orders…</div>');
 $.get('/api/orders').done(r=>{
  const orders=r.data||[];
  const rows=orders.map(o=>{
   const items=o.items||[];const summary=items.map(i=>`${escapeHtml(i.title)} × ${i.quantity} — ${escapeHtml(itemFulfilmentLabel(i))}`).join('<br>');
   const search=[o.id,o.status,o.shipping_address,...items.flatMap(i=>[i.title,i.type,i.print_status,i.carrier,i.tracking_number])].join(' ');
   const canCancel=o.status==='COMPLETED'&&items.every(i=>!['SHIPPED','DELIVERED'].includes(i.print_status));
   return `<div class="customer-order-card" data-order-search="${escapeHtml(search)}"><div class="d-flex justify-content-between flex-wrap gap-2"><div><strong>Order #${o.id}</strong><div class="small-muted">${o.created_at?new Date(o.created_at).toLocaleString():''}</div></div><div class="text-end"><strong>${money(o.total_amount)}</strong><div class="small-muted">${o.status==='COMPLETED'?'Checkout recorded (simulated)':escapeHtml(o.status)}</div></div></div><div class="customer-order-items mt-3">${summary||'No order items found.'}</div><div class="d-flex gap-2 flex-wrap mt-3"><button class="btn btn-outline-dark btn-sm" onclick="showMyOrderDetail(${o.id})">View order & delivery details</button>${canCancel?`<button class="btn btn-outline-danger btn-sm" onclick="cancelMyOrder(${o.id})">Cancel order</button>`:''}</div></div>`;
  }).join('');
  $('#detailBody').html(`<div class="d-flex justify-content-between align-items-center flex-wrap gap-2"><h3 class="mb-0">My orders</h3><span class="small-muted">${orders.length} order(s)</span></div><p class="small-muted mt-2">Search your purchases, order numbers, products and delivery updates.</p><input id="myOrdersSearch" class="form-control mb-3" type="search" placeholder="Search my orders…">${rows||'<div class="admin-empty">You have not placed any orders yet.</div>'}<div id="myOrdersNoMatch" class="admin-empty mt-3" style="display:none">No matching orders.</div>`);
  $('#myOrdersSearch').on('input',()=>searchVisibleItems('#myOrdersSearch','.customer-order-card','#myOrdersNoMatch'));
 }).fail(handleError);
}
function showMyOrderDetail(id){
 $.get(`/api/orders/${id}`).done(r=>{
  const o=r.data,items=o.items||[];
  const itemRows=items.map(i=>`<div class="customer-order-item"><div class="d-flex gap-3 align-items-start">${i.image_url?`<img class="order-item-thumb" src="${escapeHtml(i.image_url)}" alt="">`:''}<div class="flex-grow-1"><strong>${escapeHtml(i.title)}</strong><div class="small-muted">${escapeHtml(i.type)} · Quantity ${i.quantity} · ${money(i.unit_price)} each</div><div class="mt-2"><strong>${escapeHtml(itemFulfilmentLabel(i))}</strong></div>${i.type!=='EBOOK'?`<div class="small-muted">Carrier: ${escapeHtml(i.carrier||'Not assigned')}<br>Tracking number: ${escapeHtml(i.tracking_number||'Not provided')}<br>${i.shipped_at?'Shipped: '+new Date(i.shipped_at).toLocaleString()+'<br>':''}${i.delivered_at?'Delivered: '+new Date(i.delivered_at).toLocaleString():''}</div>`:'<div class="small-muted">No shipping is required for this digital item.</div>'}</div><strong>${money(Number(i.unit_price)*Number(i.quantity))}</strong></div></div>`).join('');
  const canCancel=o.status==='COMPLETED'&&items.every(i=>!['SHIPPED','DELIVERED'].includes(i.print_status));
  $('#detailBody').html(`<div class="d-flex justify-content-between align-items-center flex-wrap gap-2"><h3>Order #${o.id}</h3><div class="d-flex gap-2"><button class="btn btn-outline-dark btn-sm" onclick="showMyOrders()">Back to my orders</button>${canCancel?`<button class="btn btn-outline-danger btn-sm" onclick="cancelMyOrder(${o.id})">Cancel order</button>`:''}</div></div><p class="small-muted">Placed ${o.created_at?new Date(o.created_at).toLocaleString():''} · ${o.status==='COMPLETED'?'Checkout recorded (simulated)':escapeHtml(o.status)}</p><div class="customer-order-card">${itemRows||'No order items found.'}<hr><div class="d-flex justify-content-between"><strong>Order total</strong><strong>${money(o.total_amount)}</strong></div><div class="mt-3"><strong>Shipping address</strong><p class="mb-0">${escapeHtml(o.shipping_address||'No address on record.')}</p></div></div><p class="small-muted mt-3">Delivery updates are entered by Bibliotheia administrators. Carrier tracking links are not integrated yet.</p>`);
 }).fail(handleError);
}
function cancelMyOrder(id){
 if(!confirm(`Cancel order #${id}? This cannot be undone. Orders with shipped or delivered items cannot be cancelled.`))return;
 api('PUT',`/api/orders/${id}/cancel`,{}).done(r=>{toast(r.data?.message||'Order cancelled.');showMyOrders();updateCartCount();loadProducts()}).fail(handleError);
}
function showSubmissions(){
 $.get('/api/author/submissions').done(r=>{
  const rows=r.data||[];
  $('#detailBody').html(`<h3>My submissions</h3><p class="small-muted">Search your manuscript submissions and review decisions.</p><input id="authorSubmissionSearch" class="form-control mb-3" type="search" placeholder="Search submissions…">${rows.length?rows.map(x=>`<div class="border-bottom py-3 author-submission-row"><strong>${escapeHtml(x.title)}</strong><span class="badge text-bg-secondary ms-2">${escapeHtml(x.status)}</span><p class="small-muted mb-0">Submitted ${new Date(x.submitted_at).toLocaleDateString()} ${x.rejection_reason?'· '+escapeHtml(x.rejection_reason):''}</p></div>`).join(''):'<div class="admin-empty">No submissions yet.</div>'}<div id="authorSubmissionNoMatch" class="admin-empty mt-3" style="display:none">No matching submissions.</div>`);
  $('#authorSubmissionSearch').on('input',()=>searchVisibleItems('#authorSubmissionSearch','.author-submission-row','#authorSubmissionNoMatch'));
 }).fail(handleError);
}
function showEarnings(){
 $.get('/api/author/earnings').done(balance=>{
  $.get('/api/author/earnings/history').done(history=>{
   const rows=history.data||[];
   $('#detailBody').html(`<h3>Author earnings</h3><h2>${money(balance.data.royalty_balance)}</h2><p class="small-muted">Recorded royalty balance. Search the sales that generated royalties below.</p><input id="authorEarningsSearch" class="form-control mb-3" type="search" placeholder="Search title, date or royalty…">${rows.length?`<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Date</th><th>Book</th><th>Qty</th><th>Unit price</th><th>Royalty</th></tr></thead><tbody>${rows.map(x=>`<tr class="author-earning-row"><td>${x.created_at?new Date(x.created_at).toLocaleDateString():''}</td><td>${escapeHtml(x.title)}</td><td>${x.quantity}</td><td>${money(x.unit_price)}</td><td>${money(x.amount)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="admin-empty">No royalty transactions recorded yet.</div>'}<div id="authorEarningsNoMatch" class="admin-empty mt-3" style="display:none">No matching earnings records.</div>`);
   $('#authorEarningsSearch').on('input',()=>searchVisibleItems('#authorEarningsSearch','.author-earning-row','#authorEarningsNoMatch'));
  }).fail(handleError);
 }).fail(handleError);
}
function adminShell(title,active,body){
 const tabs=[['overview','Overview'],['products','Products'],['inventory','Inventory'],['categories','Categories'],['users','Users'],['orders','Orders'],['print-orders','Print orders'],['reviews','Reviews'],['submissions','Submissions']];
 $("#detailBody").html(`<div class="admin-head"><div><p class="eyebrow dark mb-1">BIBLIOTHEIA CONTROL ROOM</p><h3 class="mb-1">${title}</h3></div><button class="btn btn-outline-dark btn-sm" onclick="showAccount()">Back to account</button></div><div class="admin-tabs">${tabs.map(([key,label])=>`<button class="btn btn-sm ${active===key?'btn-dark':'btn-outline-dark'}" onclick="adminSection('${key}')">${label}</button>`).join('')}</div><div id="adminContent">${body||'<p class="small-muted">Loading…</p>'}</div>`);
}
function adminSection(section){
 if(section==='overview')return showAdmin();
 const labels={products:'Products',inventory:'Inventory',categories:'Categories',users:'Users',orders:'Orders','print-orders':'Print orders',reviews:'Reviews',submissions:'Manuscript submissions'};
 adminShell(labels[section],section,'<p class="small-muted">Loading live database records…</p>');
 const routes={products:'/api/admin/products',inventory:'/api/admin/inventory',categories:'/api/categories',users:'/api/admin/users',orders:'/api/admin/orders','print-orders':'/api/admin/print-orders',reviews:'/api/admin/reviews',submissions:'/api/admin/submissions'};
 $.get(routes[section]).done(r=>{
  const d=r.data||[];let html='';
  if(section==='products')html=adminProductsTable(d);
  if(section==='inventory')html=adminInventory(d);
  if(section==='categories')html=adminCategories(d);
  if(section==='users')html=adminUsers(d);
  if(section==='orders')html=adminOrders(d);
  if(section==='print-orders')html=adminPrintOrders(d);
  if(section==='reviews')html=adminReviews(d);
  if(section==='submissions')html=adminSubmissions(d);
  const placeholders={products:'Search title, category, type or status…',inventory:'Search physical products, stock status or category…',categories:'Search category names…',users:'Search name, email or role…',orders:'Search order number, customer or address…','print-orders':'Search product, customer, carrier or tracking number…',reviews:'Search product, reviewer or review text…',submissions:'Search title, author or manuscript status…'};
  $('#adminContent').html(`<div class="admin-search-box mb-3"><input id="adminSectionSearch" class="form-control" type="search" placeholder="${placeholders[section]||'Search records…'}"><span class="small-muted">Search within ${d.length} loaded record(s).</span></div>${html}<div id="adminSectionNoMatch" class="admin-empty mt-3" style="display:none">No matching records.</div>`);
  $('#adminContent').find('tbody tr, .list-group-item, .admin-record').addClass('admin-search-item');
  $('#adminSectionSearch').on('input',()=>searchVisibleItems('#adminSectionSearch','#adminContent .admin-search-item','#adminSectionNoMatch'));
  if(section==='inventory')loadInventoryMovements();
 }).fail(xhr=>$('#adminContent').html(`<div class="alert alert-danger">${escapeHtml(xhr.responseJSON?.error||'Could not load this section. Check the server console.')}</div>`));
}
function adminProductsTable(rows){return `<div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3"><p class="small-muted mb-0">${rows.length} product record(s), including unpublished and hidden items.</p><button class="btn btn-dark btn-sm" onclick="adminProductForm()">+ Add product</button></div>${rows.length?`<div class="table-responsive"><table class="table table-sm align-middle"><thead><tr><th>Image</th><th>Title</th><th>Type</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Visibility</th><th></th></tr></thead><tbody>${rows.map(p=>`<tr><td>${p.image_url?`<img class="admin-product-thumb" src="${escapeHtml(p.image_url)}" alt="">`:'<span class="small-muted">—</span>'}</td><td>${escapeHtml(p.title)}</td><td>${p.type}</td><td>${escapeHtml(p.category_name)}</td><td>${money(p.price)}</td><td>${p.type==='EBOOK'?'Unlimited':p.stock_quantity===null?'Not set':p.stock_quantity}</td><td>${p.status}</td><td>${p.is_active?'Visible':'Hidden'}</td><td><button class="btn btn-outline-dark btn-sm" onclick='adminProductForm(${JSON.stringify(p).replace(/'/g,"&#39;")})'>Edit</button> <button class="btn btn-outline-danger btn-sm" onclick="adminDeleteProduct(${p.id})">Delete</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="admin-empty">No products yet. Add your first book or item here.</div>'}`}
function adminProductForm(p){
 const editing=!!p;
 $.get('/api/categories').done(r=>{
  const opts=r.data.map(c=>`<option value="${c.id}" ${p&&p.category_id===c.id?'selected':''}>${escapeHtml(c.name)}</option>`).join('');
  const imagePreview=p?.image_url?`<img id="apImagePreview" class="admin-image-preview" src="${escapeHtml(p.image_url)}" alt="Current product image">`:`<div id="apImagePreview" class="admin-image-empty">No image uploaded yet</div>`;
  $('#adminContent').html(`<form id="adminProductForm" class="admin-form"><h5>${editing?'Edit product':'Add a product'}</h5><div class="row g-3"><div class="col-md-8"><label class="form-label">Title</label><input class="form-control" id="apTitle" required maxlength="200" value="${escapeHtml(p?.title||'')}"></div><div class="col-md-4"><label class="form-label">Price</label><input class="form-control" id="apPrice" type="number" min="0" step="0.01" required value="${p?.price??''}"></div><div class="col-md-6"><label class="form-label">Category</label><select class="form-select" id="apCategory" required>${opts}</select></div><div class="col-md-6"><label class="form-label">Format</label><select class="form-select" id="apType" ${editing?'disabled':''}><option value="PRINT" ${p?.type==='PRINT'?'selected':''}>Print book</option><option value="EBOOK" ${p?.type==='EBOOK'?'selected':''}>E-book (PDF)</option><option value="MERCH" ${p?.type==='MERCH'?'selected':''}>Merchandise</option></select></div><div class="col-12"><label class="form-label">Description</label><textarea class="form-control" id="apDescription" rows="3">${escapeHtml(p?.description||'')}</textarea></div><div class="col-12"><label class="form-label">Product image</label><div class="d-flex flex-wrap align-items-start gap-3">${imagePreview}<div class="flex-grow-1"><input id="apImage" type="file" class="form-control" accept="image/jpeg,image/png,image/webp"><div class="form-text">Choose a JPG, PNG or WEBP image (maximum 5 MB). ${editing?'Leave empty to keep the current image.':'Optional.'}</div></div></div></div><div class="col-12" id="apExtra"></div>${editing?`<div class="col-12"><label class="form-label">Visibility</label><select class="form-select" id="apActive"><option value="true" ${p.is_active?'selected':''}>Visible</option><option value="false" ${!p.is_active?'selected':''}>Hidden</option></select></div>`:''}</div><div class="d-flex gap-2 mt-3"><button class="btn btn-dark" type="submit">${editing?'Save changes':'Create product'}</button><button class="btn btn-outline-secondary" type="button" onclick="adminSection('products')">Cancel</button></div></form>`);
  const extra=()=>{
   let t=$('#apType').val();
   const stockFields=editing
    ? '<div class="form-text mt-2">Edit stock quantities in the separate Inventory section.</div>'
    : '<div class="row g-3 mt-1"><div class="col-md-4"><label class="form-label">Initial stock</label><input id="apStock" type="number" min="0" class="form-control" value="0" required></div><div class="col-md-4"><label class="form-label">Low-stock alert at</label><input id="apLowStock" type="number" min="0" class="form-control" value="5" required></div></div>';
   const printFields='<div class="row g-3"><div class="col-md-6"><label class="form-label">Page count</label><input id="apPages" type="number" min="1" class="form-control" value="200" required></div><div class="col-md-6"><label class="form-label">Print cost per copy</label><input id="apCost" type="number" min="0" step="0.01" class="form-control" value="4.00" required></div></div>';
   const merchFields='<div class="row g-3"><div class="col-md-4"><label class="form-label">Size</label><input id="apSize" class="form-control" placeholder="One size"></div><div class="col-md-4"><label class="form-label">Color</label><input id="apColor" class="form-control" placeholder="Optional"></div><div class="col-md-4"><label class="form-label">Production cost</label><input id="apCost" type="number" min="0" step="0.01" class="form-control" value="2.00"></div></div>';
   const ebookFields='<label class="form-label">PDF file</label><input id="apPdf" type="file" accept=".pdf" class="form-control" '+(editing?'':'required')+'><div class="form-text">Upload the book PDF. It will be stored in the project uploads folder.</div>';
   $('#apExtra').html(t==='PRINT'?printFields+stockFields:t==='EBOOK'?ebookFields:merchFields+stockFields);
  };
  $('#apType').on('change',extra);extra();
  $('#apImage').on('change',function(){const file=this.files[0];if(!file)return;const previewUrl=URL.createObjectURL(file);$('#apImagePreview').replaceWith(`<img id="apImagePreview" class="admin-image-preview" src="${previewUrl}" alt="Selected product image preview">`)});
  $('#adminProductForm').on('submit',function(e){
   e.preventDefault();
   const payload={title:$('#apTitle').val().trim(),description:$('#apDescription').val(),price:Number($('#apPrice').val()),categoryId:Number($('#apCategory').val())};
   const save=()=>{
    if(editing){payload.isActive=$('#apActive').val()==='true';api('PUT',`/api/admin/products/${p.id}`,payload).done(()=>{toast('Product updated.');adminSection('products');loadProducts()}).fail(handleError);return;}
    payload.type=$('#apType').val();
    const create=()=>api('POST','/api/admin/products',payload).done(()=>{toast('Product created and published.');adminSection('products');loadProducts()}).fail(handleError);
    if(payload.type==='PRINT'){payload.pageCount=Number($('#apPages').val());payload.printCost=Number($('#apCost').val());payload.stockQuantity=Number($('#apStock').val());payload.lowStockThreshold=Number($('#apLowStock').val());create();}
    else if(payload.type==='MERCH'){payload.size=$('#apSize').val();payload.color=$('#apColor').val();payload.printCost=Number($('#apCost').val());payload.stockQuantity=Number($('#apStock').val());payload.lowStockThreshold=Number($('#apLowStock').val());create();}
    else{const f=$('#apPdf')[0].files[0];if(!f){toast('Choose the PDF file first.');return;}const fd=new FormData();fd.append('file',f);$.ajax({url:'/api/files',method:'POST',data:fd,processData:false,contentType:false}).done(u=>{payload.pdfFile=u.data.fileKey;create();}).fail(handleError);}
   };
   const imageFile=$('#apImage')[0].files[0];
   if(!imageFile){payload.imageUrl=p?.image_url||null;save();return;}
   const fd=new FormData();fd.append('file',imageFile);
   $.ajax({url:'/api/admin/product-images',method:'POST',data:fd,processData:false,contentType:false})
    .done(result=>{payload.imageUrl=result.data.imageUrl;save();})
    .fail(handleError);
  });
 });
}
function adminDeleteProduct(id){if(!confirm('Delete this product? If orders or stock history exist, it will be archived instead so past records remain accurate.'))return;api('DELETE',`/api/admin/products/${id}`).done(r=>{toast(r.data?.message||'Product deleted.');adminSection('products');loadProducts()}).fail(handleError)}
function adminInventory(rows){
 if(!rows.length)return '<div class="admin-empty">No physical products to manage. E-books do not use stock quantities.</div>';
 return `<p class="small-muted">Set the available quantity for each print book and merchandise item. Checkout reduces stock automatically. E-books are unlimited.</p><div class="table-responsive"><table class="table table-sm align-middle"><thead><tr><th>Product</th><th>Type</th><th>Available</th><th>Low-stock alert</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(p=>`<tr><td><strong>${escapeHtml(p.title)}</strong><div class="small-muted">${escapeHtml(p.category_name||'')}</div></td><td>${escapeHtml(p.type)}</td><td><input class="form-control form-control-sm" style="max-width:110px" type="number" min="0" id="stockQty${p.id}" value="${p.stock_quantity===null?'':p.stock_quantity}" placeholder="Not set"></td><td><input class="form-control form-control-sm" style="max-width:110px" type="number" min="0" id="stockThreshold${p.id}" value="${p.low_stock_threshold??5}"></td><td><span class="badge ${p.stock_status==='OUT_OF_STOCK'?'text-bg-danger':p.stock_status==='LOW_STOCK'?'text-bg-warning':p.stock_status==='NOT_CONFIGURED'?'text-bg-secondary':'text-bg-success'}">${p.stock_status==='OUT_OF_STOCK'?'Out of stock':p.stock_status==='LOW_STOCK'?'Low stock':p.stock_status==='NOT_CONFIGURED'?'Not configured':'In stock'}</span></td><td><button class="btn btn-sm btn-dark" onclick="adminSaveStock(${p.id})">Save stock</button></td></tr>`).join('')}</tbody></table></div><div class="mt-4"><h5>Recent stock movements</h5><div id="inventoryMovements" class="small-muted">Loading stock history…</div></div>`;
}
function adminSaveStock(id){
 const qty=$(`#stockQty${id}`).val(),threshold=$(`#stockThreshold${id}`).val();
 if(qty===''||Number(qty)<0||!Number.isInteger(Number(qty))){toast('Enter a valid non-negative stock quantity.');return;}
 if(threshold===''||Number(threshold)<0||!Number.isInteger(Number(threshold))){toast('Enter a valid low-stock threshold.');return;}
 api('PUT',`/api/admin/products/${id}/stock`,{stockQuantity:Number(qty),lowStockThreshold:Number(threshold)}).done(()=>{toast('Stock quantity saved.');adminSection('inventory')}).fail(handleError);
}
function loadInventoryMovements(){
 $.get('/api/admin/inventory/movements').done(r=>{const rows=r.data||[];$('#inventoryMovements').html(rows.length?`<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Date</th><th>Product</th><th>Movement</th><th>Reason</th><th>Order</th></tr></thead><tbody>${rows.slice(0,30).map(m=>`<tr><td>${m.created_at?new Date(m.created_at).toLocaleString():''}</td><td>${escapeHtml(m.title)}</td><td>${m.quantity_change>0?'+':''}${m.quantity_change}</td><td>${escapeHtml(m.movement_type)}</td><td>${m.reference_order_id?'#'+m.reference_order_id:'—'}</td></tr>`).join('')}</tbody></table></div>`:'No stock movements recorded yet.')}).fail(()=>$('#inventoryMovements').text('Could not load stock history.'));
}
function adminCategories(rows){return `<form id="adminCategoryForm" class="d-flex gap-2 mb-4"><input id="newCategory" class="form-control" placeholder="New category name" required maxlength="100"><button class="btn btn-dark">Add category</button></form>${rows.length?`<ul class="list-group">${rows.map(c=>`<li class="list-group-item d-flex justify-content-between align-items-center gap-2"><div><strong>${escapeHtml(c.name)}</strong><div class="small-muted">#${c.id} · ${Number(c.product_count||0)} linked product(s)</div></div><button class="btn btn-outline-danger btn-sm" onclick="adminDeleteCategory(${c.id})">Delete</button></li>`).join('')}</ul>`:'<div class="admin-empty">No categories found.</div>'}`}

function adminUsers(rows){return rows.length?`<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th></th></tr></thead><tbody>${rows.map(u=>`<tr><td>${escapeHtml(u.name)}</td><td>${escapeHtml(u.email)}</td><td><select class="form-select form-select-sm" onchange="adminChangeRole(${u.id},this.value)"><option ${u.role==='READER'?'selected':''}>READER</option><option ${u.role==='AUTHOR'?'selected':''}>AUTHOR</option><option ${u.role==='ADMIN'?'selected':''}>ADMIN</option></select></td><td>${u.created_at?new Date(u.created_at).toLocaleDateString():''}</td><td><button class="btn btn-outline-danger btn-sm" ${currentUser&&Number(currentUser.id)===Number(u.id)?'disabled title="You cannot delete the account you are using."':''} onclick="adminDeleteUser(${u.id})">Delete</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="admin-empty">No users yet.</div>'}

function adminOrders(rows){return rows.length?`<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Date</th><th>Shipping address</th><th></th></tr></thead><tbody>${rows.map(o=>`<tr><td>#${o.id}</td><td>${escapeHtml(o.customer_name)}</td><td>${money(o.total_amount)}</td><td>${o.status}</td><td>${o.created_at?new Date(o.created_at).toLocaleDateString():''}</td><td>${escapeHtml(o.shipping_address||'—')}</td><td>${o.status==='COMPLETED'?`<button class="btn btn-sm btn-outline-danger" onclick="adminCancelOrder(${o.id})">Cancel</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="admin-empty">No orders have been placed yet.</div>'}
function adminPrintOrders(rows){return rows.length?`<div class="table-responsive"><table class="table table-sm align-middle"><thead><tr><th>Print job</th><th>Customer / order</th><th>Product</th><th>Qty</th><th>Delivery status</th><th>Carrier</th><th>Tracking number</th><th></th></tr></thead><tbody>${rows.map(o=>`<tr><td>#${o.id}</td><td>${escapeHtml(o.customer_name||'Customer')}<div class="small-muted">Order #${o.order_id}</div></td><td>${escapeHtml(o.title)}</td><td>${o.quantity}</td><td><select class="form-select form-select-sm" id="poStatus${o.id}"><option value="QUEUED_FOR_PRINT" ${o.status==='QUEUED_FOR_PRINT'?'selected':''}>Queued for printing</option><option value="PRINTING" ${o.status==='PRINTING'?'selected':''}>Being printed</option><option value="SHIPPED" ${o.status==='SHIPPED'?'selected':''}>Shipped</option><option value="DELIVERED" ${o.status==='DELIVERED'?'selected':''}>Delivered</option><option value="CANCELLED" ${o.status==='CANCELLED'?'selected':''} disabled>Cancelled</option></select></td><td><input class="form-control form-control-sm" id="poCarrier${o.id}" maxlength="80" placeholder="Carrier" value="${escapeHtml(o.carrier||'')}"></td><td><input class="form-control form-control-sm" id="poTracking${o.id}" maxlength="120" placeholder="Tracking number" value="${escapeHtml(o.tracking_number||'')}"></td><td><button class="btn btn-sm btn-dark" ${o.status==='CANCELLED'?'disabled':''} onclick="adminUpdatePrintOrder(${o.id})">Save</button><span class="visually-hidden">${escapeHtml([o.customer_email,o.shipping_address,o.tracking_number].join(' '))}</span></td></tr>`).join('')}</tbody></table></div>`:'<div class="admin-empty">No print orders yet.</div>'}
function adminReviews(rows){return rows.length?`<div class="list-group">${rows.map(r=>`<div class="list-group-item"><div class="d-flex justify-content-between"><strong>${escapeHtml(r.title)}</strong><button class="btn btn-sm btn-outline-danger" onclick="adminDeleteReview(${r.id})">Delete</button></div><div class="small-muted">${escapeHtml(r.user_name)} · ${'★'.repeat(r.rating)}</div><p class="mb-0">${escapeHtml(r.comment||'')}</p></div>`).join('')}</div>`:'<div class="admin-empty">No reviews to moderate.</div>'}
function adminSubmissions(rows){return rows.length?rows.map(v=>`<div class="admin-record"><div><strong>${escapeHtml(v.title)}</strong><div class="small-muted">${escapeHtml(v.author_name)} · ${escapeHtml(v.category_name)} · ${money(v.price)}</div><div class="small-muted">Manuscript file: ${escapeHtml(v.manuscript_file)}</div></div><div class="d-flex gap-2 mt-2"><button class="btn btn-sm btn-success" onclick="approveSubmission(${v.id})">Approve</button><button class="btn btn-sm btn-outline-danger" onclick="rejectSubmission(${v.id})">Reject</button></div></div>`).join(''):'<div class="admin-empty">No pending manuscripts.</div>'}
function adminChangeRole(id,role){api('PUT',`/api/admin/users/${id}/role`,{role}).done(()=>toast('User role updated.')).fail(handleError)}
function adminDeleteCategory(id){if(!confirm('Delete this category? Categories linked to products cannot be deleted.'))return;api('DELETE',`/api/admin/categories/${id}`).done(r=>{toast(r.data?.message||'Category deleted.');adminSection('categories');loadCategories()}).fail(handleError)}
function adminDeleteUser(id){if(!confirm('Permanently delete this user account? Accounts with orders, products, reviews or audit history are protected.'))return;api('DELETE',`/api/admin/users/${id}`).done(r=>{toast(r.data?.message||'User deleted.');adminSection('users')}).fail(handleError)}
function adminUpdatePrintOrder(id){const payload={status:$(`#poStatus${id}`).val(),carrier:$(`#poCarrier${id}`).val().trim(),trackingNumber:$(`#poTracking${id}`).val().trim()};api('PUT',`/api/admin/print-orders/${id}/status`,payload).done(()=>{toast('Delivery status saved.');adminSection('print-orders')}).fail(handleError)}
function adminCancelOrder(id){if(!confirm('Cancel this order? If it has not shipped, physical stock will be returned to inventory.'))return;api('PUT',`/api/admin/orders/${id}/cancel`,{}).done(()=>{toast('Order cancelled and stock restored where applicable.');adminSection('orders')}).fail(handleError)}
function adminDeleteReview(id){if(!confirm('Delete this review?'))return;api('DELETE',`/api/admin/reviews/${id}`).done(()=>{toast('Review removed.');adminSection('reviews')}).fail(handleError)}
function showAdmin(){adminShell('Administration','overview','<div class="row g-3" id="adminStats"><div class="col-12 small-muted">Loading live statistics…</div></div><div class="mt-4"><h5>Search across the dashboard</h5><input id="adminGlobalSearch" class="form-control" type="search" placeholder="Search products, users, orders, reviews or submissions…"><div id="adminGlobalSearchResults" class="mt-3"></div></div><div class="mt-4"><h5>Quick actions</h5><button class="btn btn-dark btn-sm" onclick="adminSection(\'products\')">Manage products</button> <button class="btn btn-outline-dark btn-sm" onclick="adminProductForm()">+ Add product</button></div>');
 $.get('/api/admin/stats').done(r=>{const s=r.data||{};const cards=[['Total users',s.total_users||0],['Published products',s.published_products||0],['Pending submissions',s.pending_submissions||0],['Orders',s.total_orders||0],['Gross sales',money(s.gross_sales)],['Low stock',s.low_stock||0],['Out of stock',s.out_of_stock||0],['Stock not set',s.stock_not_configured||0]];$('#adminStats').html(cards.map(([k,v])=>`<div class="col-6 col-lg"><div class="admin-stat"><span>${k}</span><strong>${v}</strong></div></div>`).join(''))}).fail(xhr=>$('#adminStats').html(`<div class="col-12 alert alert-danger">Could not load statistics: ${escapeHtml(xhr.responseJSON?.error||'Server error')}</div>`));
 $('#adminGlobalSearch').on('input',function(){clearTimeout(window.adminGlobalSearchTimer);const q=$(this).val().trim();if(!q){$('#adminGlobalSearchResults').empty();return;}window.adminGlobalSearchTimer=setTimeout(()=>searchAdminEverywhere(q),300)});
}
let adminGlobalSearchSequence=0;
function searchAdminEverywhere(term){
 const sequence=++adminGlobalSearchSequence,q=term.toLowerCase();
 const sections=[['products','Products','/api/admin/products'],['inventory','Inventory','/api/admin/inventory'],['categories','Categories','/api/categories'],['users','Users','/api/admin/users'],['orders','Orders','/api/admin/orders'],['print-orders','Print orders','/api/admin/print-orders'],['reviews','Reviews','/api/admin/reviews'],['submissions','Submissions','/api/admin/submissions']];
 $('#adminGlobalSearchResults').html('<span class="small-muted">Searching live records…</span>');
 Promise.all(sections.map(([key,label,url])=>$.get(url).then(r=>({key,label,rows:r.data||[]}))))
  .then(groups=>{
   if(sequence!==adminGlobalSearchSequence)return;
   const hits=[];
   groups.forEach(g=>g.rows.forEach(row=>{if(JSON.stringify(row).toLowerCase().includes(q)){const title=row.title||row.name||row.customer_name||row.email||('Record #'+(row.id??''));const detail=[row.email,row.status,row.role,row.category_name,row.title].filter(Boolean).join(' · ');hits.push(`<div class="list-group-item d-flex justify-content-between align-items-center gap-3"><div><strong>${escapeHtml(title)}</strong><div class="small-muted">${escapeHtml(detail||g.label)}</div></div><button class="btn btn-sm btn-outline-dark" onclick="adminSection('${g.key}')">Open ${g.label.toLowerCase()}</button></div>`);}}));
   $('#adminGlobalSearchResults').html(hits.length?`<div class="small-muted mb-2">${hits.length} matching record(s)</div><div class="list-group">${hits.slice(0,50).join('')}</div>`:'<div class="admin-empty">No matching records found.</div>');
  }).catch(()=>{if(sequence===adminGlobalSearchSequence)$('#adminGlobalSearchResults').html('<div class="alert alert-warning">Could not search all sections. Try searching within an individual section.</div>')});
}
$(document).on('submit','#adminCategoryForm',function(e){e.preventDefault();api('POST','/api/admin/categories',{name:$('#newCategory').val().trim()}).done(()=>{toast('Category added.');adminSection('categories');loadCategories()}).fail(handleError)});
function approveSubmission(id){let pages=prompt("Page count for this print book:","200");let cost=prompt("Print cost per copy:","4.00");api("PUT",`/api/admin/submissions/${id}/approve`,{pageCount:Number(pages||200),printCost:Number(cost||0)}).done(()=>{toast("Submission approved.");showAdmin()}).fail(handleError)}
function rejectSubmission(id){let reason=prompt("Reason for rejection:");if(reason)api("PUT",`/api/admin/submissions/${id}/reject`,{reason}).done(()=>{toast("Submission rejected.");showAdmin()}).fail(handleError)}
$("#submitBookBtn").on("click",()=>{if(!currentUser){toast("Sign in with an AUTHOR account first.");openAuth();return}if(currentUser.role!=="AUTHOR"){toast("An AUTHOR account is required.");return}loadCategories();modal("submissionModal").show()});
$("#submissionForm").on("submit",function(e){
 e.preventDefault();let file=$("#subFile")[0].files[0];if(!file)return;
 let fd=new FormData();fd.append("file",file);
 $.ajax({url:"/api/files",method:"POST",data:fd,processData:false,contentType:false}).done(upload=>{
  api("POST","/api/author/submissions",{title:$("#subTitle").val(),description:$("#subDescription").val(),price:Number($("#subPrice").val()),categoryId:Number($("#subCategory").val()),manuscriptFile:upload.data.fileKey})
  .done(()=>{modal("submissionModal").hide();$("#submissionForm")[0].reset();toast("Your manuscript has been submitted for review.")}).fail(handleError)
 }).fail(handleError)
});
$("#checkoutBtn").on("click",function(){
 const address=String($("#checkoutShippingAddress").val()||"").trim();
 if(!address){toast("Please enter your shipping address before placing the order.");$("#checkoutShippingAddress").trigger("focus");return;}
 if(address.length>500){toast("Shipping address must be 500 characters or fewer.");return;}
 api("POST","/api/orders",{shippingAddress:address}).done(x=>{modal("cartModal").hide();updateCartCount();toast("Order #"+x.data.orderId+" completed (simulated).");loadProducts()}).fail(handleError)
});
$("#cartNav").on("click",showCart);
$("#searchInput").on("input",()=>{clearTimeout(window.searchTimer);window.searchTimer=setTimeout(loadProducts,300)});
$("#typeFilter").on("change",loadProducts);
$("#year").text(new Date().getFullYear());
$(function(){applyRoleControls();refreshMe().always(()=>{applyRoleControls();loadProducts();updateCartCount();loadCategories()})});
