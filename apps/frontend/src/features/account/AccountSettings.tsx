import ChangePasswordForm from "./ChangePasswordForm";
import DeleteAccount from "./DeleteAccount";
import "./AccountSettings.css";

export default function AccountSettings() {
  return (
    <>
      <ChangePasswordForm />
      <DeleteAccount />
    </>
  );
}
