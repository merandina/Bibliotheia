package com.bibliotheia;

import jakarta.servlet.http.HttpSession;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.*;
import java.math.BigDecimal;
import java.sql.*;
import java.util.*;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final JdbcTemplate db;
    private final PasswordEncoder encoder;
    private static final String USER = "BIBLIOTHEIA_USER";
    private static final Path UPLOAD_DIR = Paths.get("uploads").toAbsolutePath();
    private static final Path PRODUCT_IMAGE_DIR = UPLOAD_DIR.resolve("product-images");

    public ApiController(JdbcTemplate db, PasswordEncoder encoder) {
        this.db = db;
        this.encoder = encoder;
    }

    private Map<String,Object> current(HttpSession s) {
        Object u = s.getAttribute(USER);
        if (u == null) throw new IllegalArgumentException("Please sign in first.");
        return (Map<String,Object>) u;
    }
    private Map<String,Object> requireRole(HttpSession s, String... roles) {
        Map<String,Object> u = current(s);
        String role = String.valueOf(u.get("role"));
        if (Arrays.stream(roles).noneMatch(role::equals)) throw new IllegalArgumentException("You do not have permission to perform this action.");
        return u;
    }
    private int uid(HttpSession s) { return ((Number) current(s).get("id")).intValue(); }
    private Map<String,Object> ok(Object data) { return Map.of("data", data); }
    private Map<String,Object> row(String sql, Object... args) {
        return db.queryForMap(sql, args);
    }
    private List<Map<String,Object>> rows(String sql, Object... args) {
        return db.queryForList(sql, args);
    }
    private int number(Object o) { return ((Number)o).intValue(); }
    private String str(Map<String,Object> m, String k) { return m.get(k)==null ? null : String.valueOf(m.get(k)); }
    private BigDecimal money(Object o) { return new BigDecimal(String.valueOf(o)); }
    private void ensure(boolean condition, String message) { if (!condition) throw new IllegalArgumentException(message); }

    // 1 REGISTER
    @PostMapping("/auth/register")
    public Map<String,Object> register(@RequestBody Map<String,Object> b, HttpSession session) {
        String name = str(b,"name"), email = str(b,"email"), password = str(b,"password");
        ensure(name!=null && !name.isBlank() && email!=null && email.contains("@") && password!=null && password.length()>=8,
                "Provide a name, valid email and password of at least 8 characters.");
        String role = Optional.ofNullable(str(b,"role")).orElse("READER").toUpperCase();
        ensure(role.equals("READER") || role.equals("AUTHOR"), "Public registration is limited to READER or AUTHOR.");
        db.update("INSERT INTO Users(name,email,password_hash,role) VALUES(?,?,?,?)", name.trim(),email.toLowerCase(),encoder.encode(password),role);
        Map<String,Object> user = row("SELECT id,name,email,role,royalty_balance,created_at FROM Users WHERE email=?",email.toLowerCase());
        session.setAttribute(USER,user);
        return ok(user);
    }

    // 2 LOGIN
    @PostMapping("/auth/login")
    public Map<String,Object> login(@RequestBody Map<String,Object> b, HttpSession session) {
        String email=str(b,"email"), password=str(b,"password");
        ensure(email!=null && password!=null,"Email and password are required.");
        List<Map<String,Object>> found=rows("SELECT id,name,email,password_hash,role,royalty_balance,created_at FROM Users WHERE email=?",email.toLowerCase());
        ensure(!found.isEmpty() && encoder.matches(password,String.valueOf(found.get(0).get("password_hash"))),"Invalid email or password.");
        Map<String,Object> user=new HashMap<>(found.get(0)); user.remove("password_hash");
        session.setAttribute(USER,user); return ok(user);
    }

    // 3 LOGOUT
    @PostMapping("/auth/logout")
    public Map<String,Object> logout(HttpSession session) { session.invalidate(); return ok(Map.of("message","Signed out.")); }

    // 4 ME
    @GetMapping("/users/me")
    public Map<String,Object> me(HttpSession s) { return ok(current(s)); }

    // 5 UPDATE ME
    @PutMapping("/users/me")
    public Map<String,Object> updateMe(@RequestBody Map<String,Object> b,HttpSession s) {
        int id=uid(s); String name=str(b,"name");
        ensure(name!=null && !name.isBlank(),"Name is required.");
        db.update("UPDATE Users SET name=? WHERE id=?",name.trim(),id);
        Map<String,Object> u=row("SELECT id,name,email,role,royalty_balance,created_at FROM Users WHERE id=?",id);
        s.setAttribute(USER,u); return ok(u);
    }

    // 6 PRODUCTS
    @GetMapping("/products")
    public Map<String,Object> products(@RequestParam(name="type", required=false) String type,
                                       @RequestParam(name="category", required=false) Integer category,
                                       @RequestParam(name="search", required=false) String search) {
        StringBuilder q=new StringBuilder("SELECT p.id,p.title,p.description,p.price,p.type,p.status,p.author_id,p.category_id,p.created_at,p.is_active,p.image_url,p.stock_quantity,c.name category_name,u.name author_name FROM Products p JOIN Categories c ON c.id=p.category_id LEFT JOIN Users u ON u.id=p.author_id WHERE p.status='PUBLISHED' AND p.is_active=1");
        List<Object> args=new ArrayList<>();
        if(type!=null&&!type.isBlank()){q.append(" AND p.type=?");args.add(type.toUpperCase());}
        if(category!=null){q.append(" AND p.category_id=?");args.add(category);}
        if(search!=null&&!search.isBlank()){q.append(" AND (p.title LIKE ? OR p.description LIKE ?)");args.add("%"+search+"%");args.add("%"+search+"%");}
        q.append(" ORDER BY p.created_at DESC");
        return ok(db.queryForList(q.toString(),args.toArray()));
    }

    // 7 PRODUCT DETAIL
    @GetMapping("/products/{id}")
    public Map<String,Object> product(@PathVariable("id") int id) {
        Map<String,Object> p=row("SELECT p.*,c.name category_name,u.name author_name,ISNULL((SELECT AVG(CAST(r.rating AS DECIMAL(4,2))) FROM Reviews r WHERE r.product_id=p.id),0) average_rating,ISNULL((SELECT COUNT(*) FROM Reviews r WHERE r.product_id=p.id),0) review_count FROM Products p JOIN Categories c ON c.id=p.category_id LEFT JOIN Users u ON u.id=p.author_id WHERE p.id=? AND p.status='PUBLISHED' AND p.is_active=1",id);
        String type=String.valueOf(p.get("type"));
        if(type.equals("PRINT")) p.put("details", db.queryForList("SELECT page_count,print_cost FROM PrintBookDetails WHERE product_id=?",id));
        if(type.equals("EBOOK")) p.put("details",db.queryForList("SELECT product_id FROM EbookDetails WHERE product_id=?",id));
        if(type.equals("MERCH")) p.put("details",db.queryForList("SELECT size,color,print_cost FROM MerchDetails WHERE product_id=?",id));
        return ok(p);
    }

    // 8 CATEGORIES
    @GetMapping("/categories")
    public Map<String,Object> categories() {
        return ok(rows("SELECT c.id,c.name,COUNT(p.id) product_count FROM Categories c LEFT JOIN Products p ON p.category_id=c.id GROUP BY c.id,c.name ORDER BY c.name"));
    }

    // 9 LIBRARY
    @GetMapping("/library")
    public Map<String,Object> library(HttpSession s) {
        int id=uid(s);
        return ok(rows("""
            SELECT DISTINCT p.id,p.title,p.description,p.price,p.type,p.author_id,u.name author_name
            FROM Products p LEFT JOIN Users u ON u.id=p.author_id
            WHERE p.type='EBOOK' AND p.status='PUBLISHED' AND p.price=0
            UNION
            SELECT p.id,p.title,p.description,p.price,p.type,p.author_id,u.name author_name
            FROM OrderItems oi JOIN Orders o ON o.id=oi.order_id JOIN Products p ON p.id=oi.product_id
            LEFT JOIN Users u ON u.id=p.author_id WHERE o.user_id=? AND p.type='EBOOK'
            ORDER BY title
            """,id));
    }

    // 10 DOWNLOAD - returns the configured storage key/path, not an unrestricted file stream
    @GetMapping("/products/{id}/download")
    public Map<String,Object> download(@PathVariable("id") int id,HttpSession s) {
        Map<String,Object> p=row("SELECT p.id,p.type,p.price,e.pdf_file FROM Products p JOIN EbookDetails e ON e.product_id=p.id WHERE p.id=? AND p.status='PUBLISHED' AND p.is_active=1 AND p.type='EBOOK'",id);
        int user=uid(s);
        boolean entitled=money(p.get("price")).compareTo(BigDecimal.ZERO)==0 ||
                !rows("SELECT oi.id FROM OrderItems oi JOIN Orders o ON o.id=oi.order_id WHERE o.user_id=? AND oi.product_id=?",user,id).isEmpty();
        ensure(entitled,"Purchase this e-book before downloading it.");
        String key=String.valueOf(p.get("pdf_file"));
        return ok(Map.of("productId",id,"downloadPath",key,"message","Access verified. Configure protected file delivery before production."));
    }

    // 11 PRODUCT REVIEWS
    @GetMapping("/products/{id}/reviews")
    public Map<String,Object> reviews(@PathVariable("id") int id) {
        return ok(rows("SELECT r.id,r.product_id,r.user_id,u.name user_name,r.rating,r.comment,r.created_at FROM Reviews r JOIN Users u ON u.id=r.user_id WHERE r.product_id=? ORDER BY r.created_at DESC",id));
    }

    // 12 CREATE REVIEW
    @PostMapping("/products/{id}/reviews")
    public Map<String,Object> createReview(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        int user=uid(s), rating=number(b.get("rating")); ensure(rating>=1&&rating<=5,"Rating must be between 1 and 5.");
        ensure(!rows("SELECT id FROM Products WHERE id=? AND status='PUBLISHED' AND is_active=1",id).isEmpty(),"Product not found.");
        ensure(rows("SELECT id FROM Reviews WHERE product_id=? AND user_id=?",id,user).isEmpty(),"You have already reviewed this product.");
        db.update("INSERT INTO Reviews(product_id,user_id,rating,comment) VALUES(?,?,?,?)",id,user,rating,str(b,"comment"));
        return ok(Map.of("message","Review submitted."));
    }

    // 13 UPDATE REVIEW
    @PutMapping("/reviews/{id}")
    public Map<String,Object> updateReview(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        int user=uid(s), rating=number(b.get("rating")); ensure(rating>=1&&rating<=5,"Rating must be between 1 and 5.");
        ensure(db.update("UPDATE Reviews SET rating=?,comment=? WHERE id=? AND user_id=?",rating,str(b,"comment"),id,user)>0,"Review not found or not yours.");
        return ok(Map.of("message","Review updated."));
    }

    // 14 DELETE REVIEW
    @DeleteMapping("/reviews/{id}")
    public Map<String,Object> deleteReview(@PathVariable("id") int id,HttpSession s) {
        int user=uid(s);
        ensure(db.update("DELETE FROM Reviews WHERE id=? AND user_id=?",id,user)>0,"Review not found or not yours.");
        return ok(Map.of("message","Review deleted."));
    }

    // 15 ADMIN REVIEWS
    @GetMapping("/admin/reviews")
    public Map<String,Object> adminReviews(HttpSession s) {
        requireRole(s,"ADMIN");
        return ok(rows("SELECT r.id,r.product_id,p.title,r.user_id,u.name user_name,r.rating,r.comment,r.created_at FROM Reviews r JOIN Products p ON p.id=r.product_id JOIN Users u ON u.id=r.user_id ORDER BY r.created_at DESC"));
    }

    // 16 ADMIN DELETE REVIEW
    @DeleteMapping("/admin/reviews/{id}")
    public Map<String,Object> adminDeleteReview(@PathVariable("id") int id,HttpSession s) {
        requireRole(s,"ADMIN"); ensure(db.update("DELETE FROM Reviews WHERE id=?",id)>0,"Review not found.");
        return ok(Map.of("message","Review removed."));
    }

    // 17 CART
    @GetMapping("/cart")
    public Map<String,Object> cart(HttpSession s) {
        int user=number(requireRole(s,"READER","AUTHOR").get("id"));
        Map<String,Object> c=getCart(user);
        List<Map<String,Object>> items=rows("SELECT ci.id,ci.product_id,ci.quantity,p.title,p.price,p.type,p.status,p.is_active,p.stock_quantity FROM CartItems ci JOIN Products p ON p.id=ci.product_id WHERE ci.cart_id=? ORDER BY ci.id",c.get("id"));
        BigDecimal total=BigDecimal.ZERO;
        for(Map<String,Object> i:items) total=total.add(money(i.get("price")).multiply(new BigDecimal(String.valueOf(i.get("quantity")))));
        return ok(Map.of("items",items,"total",total));
    }
    private Map<String,Object> getCart(int user) {
        List<Map<String,Object>> c=rows("SELECT id,user_id,created_at FROM Carts WHERE user_id=?",user);
        if(c.isEmpty()){db.update("INSERT INTO Carts(user_id) VALUES(?)",user);return row("SELECT id,user_id,created_at FROM Carts WHERE user_id=?",user);}
        return c.get(0);
    }
    private void ensureRoleReaderOrAuthor(HttpSession s) { requireRole(s,"READER","AUTHOR"); }

    // 18 ADD CART ITEM
    @PostMapping("/cart/items")
    public Map<String,Object> addCartItem(@RequestBody Map<String,Object> b,HttpSession s) {
        int user=number(requireRole(s,"READER","AUTHOR").get("id")), product=number(b.get("productId")), quantity=Optional.ofNullable(b.get("quantity")).map(this::number).orElse(1);
        ensure(quantity>0,"Quantity must be positive.");
        Map<String,Object> p=row("SELECT id,type,price,stock_quantity FROM Products WHERE id=? AND status='PUBLISHED' AND is_active=1",product);
        boolean physical=!"EBOOK".equals(p.get("type"));
        if(!physical) quantity=1;
        Map<String,Object> c=getCart(user);
        List<Map<String,Object>> existing=rows("SELECT id,quantity FROM CartItems WHERE cart_id=? AND product_id=?",c.get("id"),product);
        if(physical) {
            ensure(p.get("stock_quantity")!=null,"Stock has not been configured for this item yet. Please contact the store.");
            int alreadyInCart=existing.isEmpty()?0:number(existing.get(0).get("quantity"));
            int available=number(p.get("stock_quantity"));
            ensure(alreadyInCart+quantity<=available,"Only "+available+" unit(s) are currently in stock.");
        }
        if(existing.isEmpty()) db.update("INSERT INTO CartItems(cart_id,product_id,quantity) VALUES(?,?,?)",c.get("id"),product,quantity);
        else db.update("UPDATE CartItems SET quantity=? WHERE id=?", physical?number(existing.get(0).get("quantity"))+quantity:1,existing.get(0).get("id"));
        return ok(Map.of("message","Added to cart."));
    }

    // 19 UPDATE CART ITEM
    @PutMapping("/cart/items/{id}")
    public Map<String,Object> updateCartItem(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        int quantity=number(b.get("quantity")); ensure(quantity>0,"Quantity must be positive.");
        int user=number(requireRole(s,"READER","AUTHOR").get("id"));
        Map<String,Object> item=row("SELECT ci.id,p.type,p.stock_quantity FROM CartItems ci JOIN Carts c ON c.id=ci.cart_id JOIN Products p ON p.id=ci.product_id WHERE ci.id=? AND c.user_id=?",id,user);
        if(!"EBOOK".equals(item.get("type"))) {
            ensure(item.get("stock_quantity")!=null,"Stock has not been configured for this item yet.");
            ensure(quantity<=number(item.get("stock_quantity")),"Only "+item.get("stock_quantity")+" unit(s) are currently in stock.");
        } else quantity=1;
        db.update("UPDATE CartItems SET quantity=? WHERE id=?",quantity,id);
        return ok(Map.of("message","Cart updated."));
    }

    // 20 DELETE CART ITEM
    @DeleteMapping("/cart/items/{id}")
    public Map<String,Object> deleteCartItem(@PathVariable("id") int id,HttpSession s) {
        int user=number(requireRole(s,"READER","AUTHOR").get("id")); ensure(db.update("DELETE ci FROM CartItems ci JOIN Carts c ON c.id=ci.cart_id WHERE ci.id=? AND c.user_id=?",id,user)>0,"Cart item not found.");
        return ok(Map.of("message","Removed from cart."));
    }

    // 21 CHECKOUT STORED PROCEDURE
    @PostMapping("/orders")
    public Map<String,Object> checkout(@RequestBody Map<String,Object> b,HttpSession s) {
        int user=number(requireRole(s,"READER","AUTHOR").get("id"));
        String address=str(b,"shippingAddress");
        ensure(address!=null && !address.isBlank(),"Please enter a shipping address before placing your order.");
        ensure(address.length()<=500,"Shipping address must be 500 characters or fewer.");
        List<Map<String,Object>> unavailable=rows("SELECT p.title,ci.quantity,p.stock_quantity FROM CartItems ci JOIN Carts c ON c.id=ci.cart_id JOIN Products p ON p.id=ci.product_id WHERE c.user_id=? AND p.type IN ('PRINT','MERCH') AND (p.stock_quantity IS NULL OR p.stock_quantity<ci.quantity)",user);
        if(!unavailable.isEmpty()) {
            Map<String,Object> first=unavailable.get(0);
            throw new IllegalArgumentException("Insufficient stock for '"+first.get("title")+"'. Available: "+(first.get("stock_quantity")==null?"not configured":first.get("stock_quantity"))+"; in cart: "+first.get("quantity")+".");
        }
        Map<String,Object> result=db.queryForMap("EXEC dbo.sp_Checkout ?, ?",user,address);
        return ok(result);
    }

    // 22 CUSTOMER ORDER HISTORY. Both READER and AUTHOR accounts can see only their own orders.
    @GetMapping("/orders")
    public Map<String,Object> orders(HttpSession s) {
        int userId=number(requireRole(s,"READER","AUTHOR").get("id"));
        List<Map<String,Object>> orderList=rows(
                "SELECT id,user_id,total_amount,status,shipping_address,created_at FROM Orders WHERE user_id=? ORDER BY created_at DESC",userId);
        for (Map<String,Object> order : orderList) {
            int orderId=((Number)order.get("id")).intValue();
            order.put("items",orderItems(orderId));
        }
        return ok(orderList);
    }

    // 23 ORDER DETAIL. The ownership predicate prevents customers from viewing another user's order.
    @GetMapping("/orders/{id}")
    public Map<String,Object> order(@PathVariable("id") int id,HttpSession s) {
        int userId=number(requireRole(s,"READER","AUTHOR").get("id"));
        Map<String,Object> o=row("SELECT id,user_id,total_amount,status,shipping_address,created_at FROM Orders WHERE id=? AND user_id=?",id,userId);
        o.put("items",orderItems(id));
        return ok(o);
    }

    // Customers may cancel only their own order. The stored procedure rejects cancellation after shipment/delivery and restores eligible stock/royalties.
    @Transactional
    @PutMapping("/orders/{id}/cancel")
    public Map<String,Object> cancelCustomerOrder(@PathVariable("id") int id,HttpSession s) {
        int customerId=number(requireRole(s,"READER","AUTHOR").get("id"));
        ensure(!rows("SELECT id FROM Orders WHERE id=? AND user_id=?",id,customerId).isEmpty(),"Order not found.");
        db.queryForList("EXEC dbo.sp_CancelOrder ?, ?",id,customerId);
        return ok(Map.of("message","Order cancelled. Eligible physical stock and royalties have been restored."));
    }

    private List<Map<String,Object>> orderItems(int orderId) {
        return rows("""
                SELECT oi.id,oi.product_id,p.title,p.type,p.image_url,oi.quantity,oi.unit_price,oi.unit_cost,
                       po.id print_order_id,po.status print_status,po.carrier,po.tracking_number,
                       po.queued_at,po.shipped_at,po.delivered_at
                FROM OrderItems oi
                JOIN Products p ON p.id=oi.product_id
                LEFT JOIN PrintOrders po ON po.order_item_id=oi.id
                WHERE oi.order_id=? ORDER BY oi.id
                """,orderId);
    }

    // 24 AUTHOR SUBMISSION (physical print books per supplied schema)
    @PostMapping("/author/submissions")
    public Map<String,Object> submit(@RequestBody Map<String,Object> b,HttpSession s) {
        int author=number(requireRole(s,"AUTHOR").get("id"));
        String title=str(b,"title"),description=str(b,"description"),file=str(b,"manuscriptFile");
        int category=number(b.get("categoryId"));
        ensure(title!=null&&!title.isBlank()&&file!=null&&!file.isBlank(),"Title and manuscript file reference are required.");
        int productId=insertIdentity("INSERT INTO Products(title,description,price,type,status,author_id,category_id) VALUES(?,?,?,'PRINT','PENDING',?,?)",title,description,Optional.ofNullable(b.get("price")).map(this::money).orElse(BigDecimal.ZERO),author,category);
        db.update("INSERT INTO PrintBookDetails(product_id,page_count,print_cost) VALUES(?,?,?)",productId,1,BigDecimal.ZERO);
        db.update("INSERT INTO Submissions(product_id,manuscript_file) VALUES(?,?)",productId,file);
        return ok(Map.of("productId",productId,"status","PENDING"));
    }
    private int insertIdentity(String sql,Object... args) {
        return db.queryForObject(sql+"; SELECT CAST(SCOPE_IDENTITY() AS INT)",Integer.class,args);
    }

    // 25 AUTHOR SUBMISSIONS
    @GetMapping("/author/submissions")
    public Map<String,Object> authorSubmissions(HttpSession s) {
        int author=number(requireRole(s,"AUTHOR").get("id"));
        return ok(rows("SELECT sub.id,sub.product_id,sub.submitted_at,sub.reviewed_at,sub.rejection_reason,sub.manuscript_file,p.title,p.status,p.price,p.type FROM Submissions sub JOIN Products p ON p.id=sub.product_id WHERE p.author_id=? ORDER BY sub.submitted_at DESC",author));
    }

    // 26 AUTHOR SUBMISSION DETAIL
    @GetMapping("/author/submissions/{id}")
    public Map<String,Object> authorSubmission(@PathVariable("id") int id,HttpSession s) {
        int author=number(requireRole(s,"AUTHOR").get("id"));
        return ok(row("SELECT sub.id,sub.product_id,sub.submitted_at,sub.reviewed_at,sub.rejection_reason,sub.manuscript_file,p.title,p.description,p.status,p.price,p.type FROM Submissions sub JOIN Products p ON p.id=sub.product_id WHERE sub.id=? AND p.author_id=?",id,author));
    }

    // 27 UPDATE PENDING SUBMISSION
    @PutMapping("/author/submissions/{id}")
    public Map<String,Object> updateSubmission(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        int author=number(requireRole(s,"AUTHOR").get("id"));
        Map<String,Object> sub=row("SELECT p.id product_id FROM Submissions sub JOIN Products p ON p.id=sub.product_id WHERE sub.id=? AND p.author_id=? AND p.status='PENDING'",id,author);
        db.update("UPDATE Products SET title=?,description=?,price=? WHERE id=?",str(b,"title"),str(b,"description"),money(b.get("price")),sub.get("product_id"));
        if(str(b,"manuscriptFile")!=null) db.update("UPDATE Submissions SET manuscript_file=? WHERE id=?",str(b,"manuscriptFile"),id);
        return ok(Map.of("message","Submission updated."));
    }

    // 28 AUTHOR EARNINGS
    @GetMapping("/author/earnings")
    public Map<String,Object> earnings(HttpSession s) {
        int author=number(requireRole(s,"AUTHOR").get("id"));
        return ok(row("SELECT id,name,royalty_balance FROM Users WHERE id=?",author));
    }

    // 29 AUTHOR EARNINGS HISTORY
    @GetMapping("/author/earnings/history")
    public Map<String,Object> earningsHistory(HttpSession s) {
        int author=number(requireRole(s,"AUTHOR").get("id"));
        return ok(rows("SELECT r.id,r.amount,r.created_at,oi.product_id,p.title,oi.quantity,oi.unit_price FROM Royalties r JOIN OrderItems oi ON oi.id=r.order_item_id JOIN Products p ON p.id=oi.product_id WHERE r.author_id=? ORDER BY r.created_at DESC",author));
    }

    // 30 ADMIN SUBMISSIONS
    @GetMapping("/admin/submissions")
    public Map<String,Object> adminSubmissions(@RequestParam(name="status",defaultValue="PENDING") String status,HttpSession s) {
        requireRole(s,"ADMIN");
        return ok(rows("SELECT sub.id,sub.product_id,sub.submitted_at,sub.manuscript_file,p.title,p.description,p.price,p.type,p.author_id,u.name author_name,c.name category_name FROM Submissions sub JOIN Products p ON p.id=sub.product_id JOIN Users u ON u.id=p.author_id JOIN Categories c ON c.id=p.category_id WHERE p.status=? ORDER BY sub.submitted_at",status.toUpperCase()));
    }

    // 31 ADMIN APPROVE
    @PutMapping("/admin/submissions/{id}/approve")
    public Map<String,Object> approve(@PathVariable("id") int id,@RequestBody(required=false) Map<String,Object> b,HttpSession s) {
        int admin=number(requireRole(s,"ADMIN").get("id"));
        Map<String,Object> sub=row("SELECT product_id FROM Submissions WHERE id=?",id);
        int pid=number(sub.get("product_id"));
        Map<String,Object> p=row("SELECT type FROM Products WHERE id=?",pid);
        if("PRINT".equals(p.get("type")) && b!=null) {
            db.update("UPDATE PrintBookDetails SET page_count=?,print_cost=? WHERE product_id=?",number(b.getOrDefault("pageCount",1)),money(b.getOrDefault("printCost",BigDecimal.ZERO)),pid);
        }
        db.update("UPDATE Products SET status='PUBLISHED' WHERE id=? AND status='PENDING'",pid);
        db.update("UPDATE Submissions SET reviewed_by=?,reviewed_at=SYSUTCDATETIME(),rejection_reason=NULL WHERE id=?",admin,id);
        return ok(Map.of("message","Submission approved."));
    }

    // 32 ADMIN REJECT
    @PutMapping("/admin/submissions/{id}/reject")
    public Map<String,Object> reject(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        int admin=number(requireRole(s,"ADMIN").get("id")); String reason=str(b,"reason");
        ensure(reason!=null&&!reason.isBlank(),"A rejection reason is required.");
        Map<String,Object> sub=row("SELECT product_id FROM Submissions WHERE id=?",id);
        db.update("UPDATE Products SET status='REJECTED' WHERE id=? AND status='PENDING'",sub.get("product_id"));
        db.update("UPDATE Submissions SET reviewed_by=?,reviewed_at=SYSUTCDATETIME(),rejection_reason=? WHERE id=?",admin,reason,id);
        return ok(Map.of("message","Submission rejected."));
    }

    // Admin catalogue includes drafts/rejected/hidden items as well as published products.
    @GetMapping("/admin/products")
    public Map<String,Object> adminProducts(HttpSession s) {
        requireRole(s,"ADMIN");
        return ok(rows("SELECT p.id,p.title,p.description,p.price,p.type,p.status,p.is_active,p.image_url,p.stock_quantity,p.low_stock_threshold,p.created_at,p.category_id,c.name category_name FROM Products p JOIN Categories c ON c.id=p.category_id ORDER BY p.created_at DESC"));
    }

    // 33 ADMIN CREATE PRODUCT
    @Transactional
    @PostMapping("/admin/products")
    public Map<String,Object> adminCreateProduct(@RequestBody Map<String,Object> b,HttpSession s) {
        Map<String,Object> admin=requireRole(s,"ADMIN");
        String type=str(b,"type").toUpperCase(); ensure(List.of("EBOOK","PRINT","MERCH").contains(type),"Invalid product type.");
        Integer stock=null; int threshold=5;
        if(!type.equals("EBOOK")) {
            stock=number(b.get("stockQuantity")); threshold=number(b.getOrDefault("lowStockThreshold",5));
            ensure(stock>=0,"Stock quantity cannot be negative.");
            ensure(threshold>=0,"Low-stock threshold cannot be negative.");
        }
        int id=insertIdentity("INSERT INTO Products(title,description,price,type,status,author_id,category_id,image_url,stock_quantity,low_stock_threshold) VALUES(?,?,?,?,'PUBLISHED',NULL,?,?,?,?)",
                str(b,"title"),str(b,"description"),money(b.get("price")),type,number(b.get("categoryId")),str(b,"imageUrl"),stock,threshold);
        if(type.equals("EBOOK")) db.update("INSERT INTO EbookDetails(product_id,pdf_file) VALUES(?,?)",id,str(b,"pdfFile"));
        if(type.equals("PRINT")) db.update("INSERT INTO PrintBookDetails(product_id,page_count,print_cost) VALUES(?,?,?)",id,number(b.getOrDefault("pageCount",1)),money(b.getOrDefault("printCost",BigDecimal.ZERO)));
        if(type.equals("MERCH")) db.update("INSERT INTO MerchDetails(product_id,size,color,print_cost) VALUES(?,?,?,?)",id,str(b,"size"),str(b,"color"),money(b.getOrDefault("printCost",BigDecimal.ZERO)));
        if(stock!=null && stock>0) db.update("INSERT INTO InventoryMovements(product_id,quantity_change,movement_type,note,created_by) VALUES(?,?,'INITIAL_STOCK','Initial stock at product creation',?)",id,stock,number(admin.get("id")));
        return ok(Map.of("id",id));
    }

    // 34 ADMIN UPDATE PRODUCT
    @PutMapping("/admin/products/{id}")
    public Map<String,Object> adminUpdateProduct(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        requireRole(s,"ADMIN");
        db.update("UPDATE Products SET title=?,description=?,price=?,category_id=?,is_active=?,image_url=? WHERE id=?",
                str(b,"title"),str(b,"description"),money(b.get("price")),number(b.get("categoryId")),Boolean.TRUE.equals(b.get("isActive")),str(b,"imageUrl"),id);
        return ok(Map.of("message","Product updated."));
    }

    // 35 ADMIN DELETE PRODUCT. Preserve order and inventory history by archiving referenced products.
    @Transactional
    @DeleteMapping("/admin/products/{id}")
    public Map<String,Object> adminDeleteProduct(@PathVariable("id") int id,HttpSession s) {
        requireRole(s,"ADMIN");
        Map<String,Object> product=row("SELECT id,is_active FROM Products WHERE id=?",id);
        Integer orderReferences=db.queryForObject("SELECT COUNT(*) FROM OrderItems WHERE product_id=?",Integer.class,id);
        Integer stockReferences=db.queryForObject("SELECT COUNT(*) FROM InventoryMovements WHERE product_id=?",Integer.class,id);
        if(orderReferences>0 || stockReferences>0) {
            db.update("DELETE FROM CartItems WHERE product_id=?",id);
            db.update("UPDATE Products SET is_active=0 WHERE id=?",id);
            return ok(Map.of("message","Product archived: it is removed from the public catalogue, while its order/stock history is preserved.","mode","ARCHIVED"));
        }
        db.update("DELETE FROM CartItems WHERE product_id=?",id);
        db.update("DELETE FROM Reviews WHERE product_id=?",id);
        db.update("DELETE FROM Submissions WHERE product_id=?",id);
        db.update("DELETE FROM EbookDetails WHERE product_id=?",id);
        db.update("DELETE FROM PrintBookDetails WHERE product_id=?",id);
        db.update("DELETE FROM MerchDetails WHERE product_id=?",id);
        db.update("DELETE FROM Products WHERE id=?",id);
        return ok(Map.of("message","Product permanently deleted.","mode","DELETED"));
    }

    // 36 ADMIN CREATE CATEGORY
    @PostMapping("/admin/categories")
    public Map<String,Object> adminCreateCategory(@RequestBody Map<String,Object> b,HttpSession s) {
        requireRole(s,"ADMIN"); String name=str(b,"name"); ensure(name!=null&&!name.isBlank(),"Category name is required.");
        int id=insertIdentity("INSERT INTO Categories(name) VALUES(?)",name.trim()); return ok(Map.of("id",id,"name",name));
    }

    @DeleteMapping("/admin/categories/{id}")
    public Map<String,Object> adminDeleteCategory(@PathVariable("id") int id,HttpSession s) {
        requireRole(s,"ADMIN");
        ensure(!rows("SELECT id FROM Categories WHERE id=?",id).isEmpty(),"Category not found.");
        Integer linkedProducts=db.queryForObject("SELECT COUNT(*) FROM Products WHERE category_id=?",Integer.class,id);
        ensure(linkedProducts==0,"This category is used by "+linkedProducts+" product(s). Move or delete those products before deleting the category.");
        db.update("DELETE FROM Categories WHERE id=?",id);
        return ok(Map.of("message","Category deleted."));
    }

    // 37 ADMIN USERS
    @GetMapping("/admin/users")
    public Map<String,Object> adminUsers(HttpSession s) {
        requireRole(s,"ADMIN"); return ok(rows("SELECT id,name,email,role,royalty_balance,created_at FROM Users ORDER BY created_at DESC"));
    }

    // 38 ADMIN CHANGE ROLE
    @PutMapping("/admin/users/{id}/role")
    public Map<String,Object> adminRole(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        requireRole(s,"ADMIN"); String role=str(b,"role").toUpperCase();
        ensure(List.of("READER","AUTHOR","ADMIN").contains(role),"Invalid role.");
        db.update("UPDATE Users SET role=? WHERE id=?",role,id); return ok(Map.of("message","Role updated."));
    }

    // Delete only accounts with no order, publishing, review, cart or audit history. Never permit self-deletion or removal of the last administrator.
    @Transactional
    @DeleteMapping("/admin/users/{id}")
    public Map<String,Object> adminDeleteUser(@PathVariable("id") int id,HttpSession s) {
        int actingAdmin=number(requireRole(s,"ADMIN").get("id"));
        ensure(id!=actingAdmin,"You cannot delete the administrator account you are currently using.");
        Map<String,Object> target=row("SELECT id,role FROM Users WHERE id=?",id);
        if("ADMIN".equals(target.get("role"))) {
            Integer admins=db.queryForObject("SELECT COUNT(*) FROM Users WHERE role='ADMIN'",Integer.class);
            ensure(admins>1,"The last administrator account cannot be deleted.");
        }
        Integer cartItems=db.queryForObject("SELECT COUNT(*) FROM CartItems ci JOIN Carts c ON c.id=ci.cart_id WHERE c.user_id=?",Integer.class,id);
        ensure(cartItems==0,"This account still has items in its cart. Empty the cart before deleting the account.");
        Integer references=db.queryForObject("""
            SELECT
              (SELECT COUNT(*) FROM Products WHERE author_id=?) +
              (SELECT COUNT(*) FROM Reviews WHERE user_id=?) +
              (SELECT COUNT(*) FROM Orders WHERE user_id=?) +
              (SELECT COUNT(*) FROM Royalties WHERE author_id=?) +
              (SELECT COUNT(*) FROM InventoryMovements WHERE created_by=?) +
              (SELECT COUNT(*) FROM Submissions WHERE reviewed_by=?)
            """,Integer.class,id,id,id,id,id,id);
        ensure(references==0,"This account has linked orders, products, reviews or audit history and cannot be permanently deleted.");
        db.update("DELETE FROM Carts WHERE user_id=?",id);
        db.update("DELETE FROM Users WHERE id=?",id);
        return ok(Map.of("message","User account deleted."));
    }

    // 39 ADMIN PRINT ORDERS
    @GetMapping("/admin/print-orders")
    public Map<String,Object> printOrders(HttpSession s) {
        requireRole(s,"ADMIN");
        return ok(rows("SELECT po.id,po.status,po.queued_at,po.shipped_at,po.delivered_at,po.carrier,po.tracking_number,oi.quantity,oi.unit_price,p.title,o.id order_id,o.user_id,u.name customer_name,u.email customer_email,o.shipping_address FROM PrintOrders po JOIN OrderItems oi ON oi.id=po.order_item_id JOIN Products p ON p.id=oi.product_id JOIN Orders o ON o.id=oi.order_id JOIN Users u ON u.id=o.user_id ORDER BY po.queued_at DESC"));
    }

    // 40 ADMIN UPDATE PRINT STATUS - stored procedure
    @PutMapping("/admin/print-orders/{id}/status")
    public Map<String,Object> updatePrintStatus(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        requireRole(s,"ADMIN"); String status=str(b,"status").toUpperCase();
        String carrier=str(b,"carrier"), trackingNumber=str(b,"trackingNumber");
        ensure(List.of("QUEUED_FOR_PRINT","PRINTING","SHIPPED","DELIVERED").contains(status),"Invalid print status.");
        ensure(carrier==null || carrier.length()<=80,"Carrier name must be 80 characters or fewer.");
        ensure(trackingNumber==null || trackingNumber.length()<=120,"Tracking number must be 120 characters or fewer.");
        db.queryForList("EXEC dbo.sp_UpdatePrintOrderStatus ?, ?, ?, ?",id,status,carrier,trackingNumber);
        return ok(Map.of("message","Print order delivery status updated."));
    }

    // 41 ADMIN ORDERS
    @GetMapping("/admin/orders")
    public Map<String,Object> adminOrders(HttpSession s) {
        requireRole(s,"ADMIN"); return ok(rows("SELECT o.id,o.user_id,u.name customer_name,o.total_amount,o.status,o.shipping_address,o.created_at FROM Orders o JOIN Users u ON u.id=o.user_id ORDER BY o.created_at DESC"));
    }

    @Transactional
    @PutMapping("/admin/orders/{id}/cancel")
    public Map<String,Object> cancelOrder(@PathVariable("id") int id,HttpSession s) {
        int admin=number(requireRole(s,"ADMIN").get("id"));
        db.queryForList("EXEC dbo.sp_CancelOrder ?, ?",id,admin);
        return ok(Map.of("message","Order cancelled. Physical stock has been restored where applicable."));
    }

    // INVENTORY OVERVIEW: physical products only; ebooks are not stock-controlled.
    @GetMapping("/admin/inventory")
    public Map<String,Object> adminInventory(HttpSession s) {
        requireRole(s,"ADMIN");
        return ok(rows("SELECT p.id,p.title,p.type,p.status,p.is_active,p.stock_quantity,p.low_stock_threshold,p.image_url,c.name category_name,CASE WHEN p.stock_quantity IS NULL THEN 'NOT_CONFIGURED' WHEN p.stock_quantity=0 THEN 'OUT_OF_STOCK' WHEN p.stock_quantity<=p.low_stock_threshold THEN 'LOW_STOCK' ELSE 'IN_STOCK' END stock_status FROM Products p JOIN Categories c ON c.id=p.category_id WHERE p.type IN ('PRINT','MERCH') ORDER BY p.title"));
    }

    // Absolute stock adjustment with an auditable movement record.
    @Transactional
    @PutMapping("/admin/products/{id}/stock")
    public Map<String,Object> updateProductStock(@PathVariable("id") int id,@RequestBody Map<String,Object> b,HttpSession s) {
        Map<String,Object> admin=requireRole(s,"ADMIN");
        Map<String,Object> product=row("SELECT id,type,stock_quantity FROM Products WHERE id=?",id);
        ensure(!"EBOOK".equals(product.get("type")),"E-books do not use physical inventory.");
        int newStock=number(b.get("stockQuantity"));
        int threshold=number(b.getOrDefault("lowStockThreshold",5));
        ensure(newStock>=0,"Stock quantity cannot be negative.");
        ensure(threshold>=0,"Low-stock threshold cannot be negative.");
        String note=str(b,"note"); ensure(note==null || note.length()<=250,"Stock note must be 250 characters or fewer.");
        Integer oldStock=product.get("stock_quantity")==null?null:number(product.get("stock_quantity"));
        int delta=newStock-(oldStock==null?0:oldStock);
        db.update("UPDATE Products SET stock_quantity=?,low_stock_threshold=? WHERE id=?",newStock,threshold,id);
        if(delta!=0) {
            String movement=oldStock==null?"INITIAL_STOCK":(delta>0?"RESTOCK":"ADJUSTMENT");
            db.update("INSERT INTO InventoryMovements(product_id,quantity_change,movement_type,note,created_by) VALUES(?,?,?,?,?)",id,delta,movement,note,number(admin.get("id")));
        }
        return ok(Map.of("id",id,"stockQuantity",newStock,"lowStockThreshold",threshold,"message","Inventory updated."));
    }

    @GetMapping("/admin/inventory/movements")
    public Map<String,Object> inventoryMovements(HttpSession s) {
        requireRole(s,"ADMIN");
        return ok(rows("SELECT m.id,m.product_id,p.title,m.quantity_change,m.movement_type,m.reference_order_id,m.note,m.created_at,u.name changed_by FROM InventoryMovements m JOIN Products p ON p.id=m.product_id LEFT JOIN Users u ON u.id=m.created_by ORDER BY m.created_at DESC"));
    }

    // 42 ADMIN STATS
    @GetMapping("/admin/stats")
    public Map<String,Object> stats(HttpSession s) {
        requireRole(s,"ADMIN");
        return ok(row("""
            SELECT (SELECT COUNT(*) FROM Users) total_users,
                   (SELECT COUNT(*) FROM Products WHERE status='PUBLISHED' AND is_active=1) published_products,
                   (SELECT COUNT(*) FROM Submissions sub JOIN Products p ON p.id=sub.product_id WHERE p.status='PENDING') pending_submissions,
                   (SELECT COUNT(*) FROM Orders) total_orders,
                   (SELECT ISNULL(SUM(total_amount),0) FROM Orders) gross_sales,
                   (SELECT COUNT(*) FROM Products WHERE type IN ('PRINT','MERCH') AND stock_quantity IS NULL) stock_not_configured,
                   (SELECT COUNT(*) FROM Products WHERE type IN ('PRINT','MERCH') AND stock_quantity=0) out_of_stock,
                   (SELECT COUNT(*) FROM Products WHERE type IN ('PRINT','MERCH') AND stock_quantity>0 AND stock_quantity<=low_stock_threshold) low_stock
            """));
    }

    // Admin product image upload. Files are stored outside the classpath and served by ProductImageResourceConfig.
    @PostMapping(value="/admin/product-images", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String,Object> uploadProductImage(@RequestPart("file") MultipartFile file, HttpSession s) throws IOException {
        requireRole(s,"ADMIN");
        ensure(!file.isEmpty(),"Choose an image file.");
        ensure(file.getSize() <= 5L * 1024L * 1024L,"Product images must be 5 MB or smaller.");
        String contentType = file.getContentType();
        String extension;
        if ("image/jpeg".equalsIgnoreCase(contentType)) extension = ".jpg";
        else if ("image/png".equalsIgnoreCase(contentType)) extension = ".png";
        else if ("image/webp".equalsIgnoreCase(contentType)) extension = ".webp";
        else throw new IllegalArgumentException("Upload a JPG, PNG or WEBP image.");

        Files.createDirectories(PRODUCT_IMAGE_DIR);
        String stored = UUID.randomUUID() + extension;
        Files.copy(file.getInputStream(), PRODUCT_IMAGE_DIR.resolve(stored), StandardCopyOption.REPLACE_EXISTING);
        return ok(Map.of("imageUrl", "/uploads/product-images/" + stored, "fileName", stored));
    }

    // Development helper: safe upload of manuscript/pdf files into uploads folder.
    @PostMapping(value="/files",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String,Object> upload(@RequestPart("file") MultipartFile file,HttpSession s) throws IOException {
        current(s);
        ensure(!file.isEmpty(),"Choose a file.");
        String original=Paths.get(Objects.requireNonNull(file.getOriginalFilename())).getFileName().toString();
        String ext=original.contains(".")?original.substring(original.lastIndexOf(".")).toLowerCase():"";
        ensure(List.of(".pdf",".doc",".docx").contains(ext),"Only PDF, DOC and DOCX files are accepted.");
        Files.createDirectories(UPLOAD_DIR);
        String stored=UUID.randomUUID()+ext;
        Files.copy(file.getInputStream(),UPLOAD_DIR.resolve(stored),StandardCopyOption.REPLACE_EXISTING);
        return ok(Map.of("fileKey",stored,"originalName",original));
    }
}
