import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { RecoveryCodesView } from "../src/auth/RecoveryCodesView";
import { api } from "../src/company/CompanyContext";

/** Makes a new set of recovery codes from More, replacing the old set. */
export default function NewRecoveryCodes() {
  const [codes, setCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api
      .createRecoveryCodes()
      .then(setCodes)
      .catch(() => setError("Can't make recovery codes right now. Try again."));
  }, []);

  return <RecoveryCodesView codes={codes} error={error} onContinue={() => router.back()} />;
}
