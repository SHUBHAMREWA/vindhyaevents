import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import {
  Inquiry,
  Customer,
  Booking,
  WhatsAppLog,
  PushSubscription,
  Vendor,
  Blog,
  GalleryItem,
  CatalogItem,
  Bill,
  WorkVideo,
  SubCategory,
  Service,
  Testimonial,
  TeamMember,
  AdminUser,
  SiteSetting,
} from "@/lib/models";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    // Lightweight countDocuments calls in parallel (transfers only tiny integers, not full documents)
    const [
      pendingInquiries,
      customers,
      bookings,
      whatsappLogs,
      pushSubscribers,
      vendors,
      blogs,
      gallery,
      catalog,
      bills,
      works,
      subcategories,
      services,
      testimonials,
      team,
      admins,
      settingDoc,
    ] = await Promise.all([
      Inquiry.countDocuments({ status: "pending" }),
      Customer.countDocuments(),
      Booking.countDocuments(),
      WhatsAppLog.countDocuments(),
      PushSubscription.countDocuments({ isActive: true }),
      Vendor.countDocuments(),
      Blog.countDocuments(),
      GalleryItem.countDocuments(),
      CatalogItem.countDocuments(),
      Bill.countDocuments(),
      WorkVideo.countDocuments(),
      SubCategory.countDocuments(),
      Service.countDocuments(),
      Testimonial.countDocuments(),
      TeamMember.countDocuments(),
      AdminUser.countDocuments(),
      SiteSetting.findOne({}, { heroSlides: 1 }).lean(),
    ]);

    const heroSlides = Array.isArray(settingDoc?.heroSlides) ? settingDoc.heroSlides.length : 0;

    return NextResponse.json({
      success: true,
      counts: {
        pendingInquiries,
        customers,
        bookings,
        whatsappLogs,
        pushSubscribers,
        vendors,
        blogs,
        gallery,
        catalog,
        bills,
        works,
        subcategories,
        services,
        testimonials,
        team,
        admins,
        heroSlides,
      },
    });
  } catch (error) {
    console.error("Admin summary error:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to load summary counts" },
      { status: 500 }
    );
  }
}
