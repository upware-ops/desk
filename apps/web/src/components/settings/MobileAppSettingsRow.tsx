import { msg, T, useGT, useMessages, Var } from "gt-react";
import { useState } from "react";

import { AndroidIcon, AppleIcon } from "../Icons";
import { Button as DeskButton } from "../ui/button";
import { Button } from "../ui/button-clean";
import { Popover } from "../ui/popover-clean";
import { QRCodeSvg } from "../ui/qr-code";
import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

const stores = [
  {
    label: msg("iPhone and iPad"),
    store: "App Store",
    url: "https://desk.invalid/mobile/ios",
    Icon: AppleIcon,
  },
  {
    label: "Android",
    store: "Google Play",
    url: "https://desk.invalid/mobile/android",
    Icon: AndroidIcon,
  },
];

export function MobileAppSettingsRow() {
  const searchableSetting = useSearchableSetting();
  const gt = useGT();
  const m = useMessages();
  const [openStore, setOpenStore] = useState<string | null>(null);
  return (
    <SettingsRow
      {...searchableSetting("mobile-app")}
      description={gt("Connect to your server from your phone or tablet.")}
      control={
        <div className="flex items-center gap-2">
          {stores.map(({ label, store, url, Icon }) => (
            <span key={store} className="relative flex">
              <Button
                variant="secondary"
                icon={<Icon />}
                aria-haspopup="dialog"
                aria-expanded={openStore === store}
                onClick={() => setOpenStore((current) => (current === store ? null : store))}
              >
                {m(label)}
              </Button>
              <Popover
                open={openStore === store}
                onClose={() => setOpenStore(null)}
                align="end"
                title={store}
              >
                <div className="flex flex-col items-center gap-3">
                  <p className="text-xs text-muted-foreground">
                    <T>Scan with your phone camera.</T>
                  </p>
                  <div className="rounded-lg bg-white p-1.5">
                    <QRCodeSvg
                      value={url}
                      size={128}
                      level="M"
                      marginSize={1}
                      title={gt("{store} link", { store })}
                    />
                  </div>
                  <DeskButton
                    size="sm"
                    variant="outline"
                    render={<a href={url} target="_blank" rel="noreferrer noopener" />}
                  >
                    <T>
                      Open <Var>{store}</Var>
                    </T>
                  </DeskButton>
                </div>
              </Popover>
            </span>
          ))}
        </div>
      }
    />
  );
}
