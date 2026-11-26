import { NextResponse } from "next/server";
import { pool, ensureDB } from "@/lib/db";
import { HttpError, getMerchantProfile, handleError, requireUser } from "@/lib/auth";
import { parseCustomRequest, parseId } from "@/lib/validate";

const REQUEST_STATUSES = ["قيد النظر", "تم الرد", "متوفرة", "غير متوفرة"];

const SELECT_WITH_STORE = `
  SELECT cr.*, m.store_name, m.city AS store_city
  FROM custom_requests cr
  LEFT JOIN merchants m ON m.user_id = cr.merchant_id`;

// الإدارة تشوف كل الطلبات الخاصة، والتاجر يشوف الطلبات الموجهة لمحله، والعميل يشوف طلباته
export async function GET() {
  try {
    await ensureDB();
    const user = await requireUser();

    let rows;
    if (user.role === "admin") {
      [rows] = await pool.query(`${SELECT_WITH_STORE} ORDER BY cr.id DESC`);
    } else if (user.role === "merchant") {
      [rows] = await pool.query(`${SELECT_WITH_STORE} WHERE cr.merchant_id = ? ORDER BY cr.id DESC`, [user.id]);
    } else {
      [rows] = await pool.query(`${SELECT_WITH_STORE} WHERE cr.user_id = ? ORDER BY cr.id DESC`, [user.id]);
    }

    return NextResponse.json(rows);
  } catch (error) {
    return handleError(error);
  }
}

// العميل يطلب قطعة غير متوفرة ويختار المحل (أو الإدارة) — بياناته تؤخذ من الجلسة مو من الطلب
export async function POST(request: Request) {
  try {
    await ensureDB();
    const user = await requireUser();
    if (user.role !== "client") throw new HttpError(403, "الطلبات الخاصة للعملاء فقط");

    const body = await request.json();
    const r = parseCustomRequest(body);

    let merchantId: number | null = null;
    if (body.merchant_id !== undefined && body.merchant_id !== null && body.merchant_id !== "") {
      merchantId = parseId(body.merchant_id, "المحل");
      const [m]: any = await pool.query(
        "SELECT m.user_id FROM merchants m WHERE m.user_id = ? AND m.status = 'approved'",
        [merchantId]
      );
      if (!m.length) throw new HttpError(400, "المحل المختار غير متاح");
    }

    await pool.execute(
      "INSERT INTO custom_requests (user_id, user_name, user_email, merchant_id, part_name, make, model, year, vin, notes, category, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'قيد النظر')",
      [user.id, user.name, user.email, merchantId, r.part_name, r.make, r.model, r.year, r.vin, r.notes, r.category]
    );

    return NextResponse.json({ message: "تم إرسال طلبك الخاص بنجاح!" }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}

// الرد وتحديث الحالة — الإدارة على أي طلب، والتاجر المعتمد على الطلبات الموجهة لمحله فقط
export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    if (user.role === "merchant") {
      const merchant = await getMerchantProfile(user.id);
      if (merchant?.status !== "approved") throw new HttpError(403, "حسابك كتاجر لم يُعتمد بعد من الإدارة");
    } else if (user.role !== "admin") {
      throw new HttpError(403, "هذا الإجراء غير مسموح");
    }

    const body = await request.json();
    const requestId = parseId(body.request_id, "معرف الطلب");
    const reply = body.admin_reply ? String(body.admin_reply).trim().slice(0, 2000) : "";

    let status = body.status ? String(body.status) : "قيد النظر";
    if (!REQUEST_STATUSES.includes(status)) throw new HttpError(400, "حالة الطلب غير صالحة");
    if (status === "قيد النظر" && reply) status = "تم الرد";

    const [result]: any =
      user.role === "admin"
        ? await pool.execute("UPDATE custom_requests SET status = ?, admin_reply = ? WHERE id = ?", [status, reply || null, requestId])
        : await pool.execute("UPDATE custom_requests SET status = ?, admin_reply = ? WHERE id = ? AND merchant_id = ?", [
            status,
            reply || null,
            requestId,
            user.id,
          ]);
    if (result.affectedRows === 0) throw new HttpError(404, "الطلب غير موجود");

    return NextResponse.json({ message: "تم تحديث حالة الطلب والرد بنجاح!" });
  } catch (error) {
    return handleError(error);
  }
}
