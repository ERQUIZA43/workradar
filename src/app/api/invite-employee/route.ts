import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase-admin";

function roleRank(role: string | null | undefined) {
  if (role === "Admin") return 4;
  if (role === "Manager") return 3;
  if (role === "Accountant") return 2;
  return 1;
}

function appRoleForBusinessRole(role: string) {
  if (role === "Admin") return "Admin";
  if (role === "Manager") return "Manager";
  if (role === "Accountant") return "Accountant";
  return "Staff";
}

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const accessToken = authorization.replace("Bearer ", "");

    const supabaseAuth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser(accessToken);

    if (userError || !user) {
      return NextResponse.json(
        { error: "Invalid or expired session." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { employeeId, email, name } = body;

    if (!employeeId || !email || !name) {
      return NextResponse.json(
        { error: "Employee ID, email and name are required." },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();

    const { data: actor, error: actorError } = await supabaseAdmin
      .from("employees")
      .select("id, role, app_role, status")
      .eq("auth_user_id", user.id)
      .single();

    if (actorError || !actor || actor.status !== "Active") {
      return NextResponse.json(
        { error: "Your WorkRadar employee account is not active." },
        { status: 403 }
      );
    }

    if (!["Admin", "Manager", "Accountant"].includes(actor.role)) {
      return NextResponse.json(
        { error: "You do not have permission to invite employees." },
        { status: 403 }
      );
    }

    const { data: target, error: targetError } = await supabaseAdmin
      .from("employees")
      .select("id, role, app_role, auth_user_id")
      .eq("id", employeeId)
      .single();

    if (targetError || !target) {
      return NextResponse.json(
        { error: "Employee not found." },
        { status: 404 }
      );
    }

    if (target.auth_user_id) {
      return NextResponse.json(
        { error: "This employee already has a WorkRadar login linked." },
        { status: 400 }
      );
    }

    if (
      roleRank(actor.role || actor.app_role) <=
      roleRank(target.role || target.app_role)
    ) {
      return NextResponse.json(
        { error: "You can only invite employees below your role level." },
        { status: 403 }
      );
    }

    const { data: inviteData, error: inviteError } =
      await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
        data: { name },
        redirectTo:
          "https://workradar-iota.vercel.app/set-password?type=invite",
      });

    if (inviteError) {
      return NextResponse.json(
        { error: inviteError.message },
        { status: 400 }
      );
    }

    const invitedUser = inviteData.user;

    if (!invitedUser) {
      return NextResponse.json(
        {
          error:
            "Invitation was sent, but no user record was returned.",
        },
        { status: 500 }
      );
    }

    const { error: employeeError } = await supabaseAdmin
      .from("employees")
      .update({
        auth_user_id: invitedUser.id,
        app_role: appRoleForBusinessRole(target.role),
        account_setup_complete: false,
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
    console.error("Invite employee error:", error);

    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 }
    );
  }
}
