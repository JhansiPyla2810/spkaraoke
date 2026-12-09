import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import LibraryShell from "@/components/LibraryShell";
import SubmitButton from "@/app/components/SubmitButton";
import { logout } from "../actions";
import AdminNavLinks from "./AdminNavLinks";
import { ADMIN_CSS } from "./adminCss";

// One frame for every signed-in admin page: same sidebar, same content
// width, same table/form look. Pages only supply their own content.
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthed())) redirect("/admin");
  return (
    <LibraryShell
      nav={<AdminNavLinks />}
      card={
        <div className="spk-acct">
          <p className="spk-acct-hi">Signed in as</p>
          <p className="spk-acct-name">Admin</p>
          <form action={logout} style={{ marginTop: 12 }}>
            <SubmitButton className="adm-logout" pendingLabel="Logging out...">
              Log out
            </SubmitButton>
          </form>
        </div>
      }
    >
      <style>{ADMIN_CSS}</style>
      {children}
    </LibraryShell>
  );
}
