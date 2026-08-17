import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      employeeId,
      email,
      name,
    } = body;

    if (!employeeId || !email || !name) {
      return NextResponse.json(
        {
          error:
            "Employee ID, email and name are required.",
        },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();

    const { data: inviteData, error: inviteError } =
      await supabaseAdmin.auth.admin.inviteUserByEmail(
        email,
        {
          data: {
            name,
          },
        }
      );

    if (inviteError) {
      return NextResponse.json(
        {
          error: inviteError.message,
        },
        { status: 400 }
      );
    }

    const invitedUser =
      inviteData.user;

    if (!invitedUser) {
      return NextResponse.json(
        {
          error:
            "Invitation sent, but no user record was returned.",
        },
        { status: 500 }
      );
    }

    const { error: employeeError } =
      await supabaseAdmin
        .from("employees")
        .update({
          auth_user_id: invitedUser.id,
          app_role: "Staff",
          email,
        })
        .eq("id", employeeId);

    if (employeeError) {
      return NextResponse.json(
        {
          error:
            "Invitation was created, but linking the employee failed: " +
            employeeError.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Invitation sent successfully.",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      {
        error: "Unexpected server error.",
      },
      { status: 500 }
    );
  }
}