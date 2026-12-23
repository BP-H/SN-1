"use client";

import { useState } from "react";
import ErrorBanner from "@/content/Error";
import Notification from "@/content/Notification";
import Profile from "@/content/profile/Profile";

export default function ProfilePage() {
  const [errorMsg, setErrorMsg] = useState([]);
  const [notify, setNotify] = useState([]);

  return (
    <div className="sn-profile-settings">
      {errorMsg.length > 0 && <ErrorBanner messages={errorMsg} />}
      {notify.length > 0 && <Notification messages={notify} />}

      <div className="mb-4">
        <h1 className="text-[1.45rem] font-black">Profile settings</h1>
      </div>

      <div className="flex justify-center">
        <Profile setErrorMsg={setErrorMsg} setNotify={setNotify} />
      </div>
    </div>
  );
}
