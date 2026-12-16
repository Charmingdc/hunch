import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Bookmark01Icon,
  Cancel01Icon,
  ChatBotIcon,
  Copy01Icon,
  Delete02Icon,
  Download01Icon,
  InformationCircleIcon,
  Key01Icon,
  News01Icon,
  Notification01Icon,
  PlusSignIcon,
  RefreshIcon,
  SecurityCheckIcon,
  SentIcon,
  Settings02Icon,
  SmartPhone01Icon,
  SparklesIcon,
  Tick02Icon,
  WifiDisconnected01Icon,
} from "@hugeicons/core-free-icons";

export interface IconProps {
  size?: number;
  className?: string;
}

function makeIcon(icon: IconSvgElement) {
  return function Icon({ size = 20, className }: IconProps) {
    return (
      <HugeiconsIcon
        icon={icon}
        size={size}
        strokeWidth={1.7}
        color="currentColor"
        className={className}
        aria-hidden
      />
    );
  };
}

export const IconAgent = makeIcon(ChatBotIcon);
export const IconFeed = makeIcon(News01Icon);
export const IconSettings = makeIcon(Settings02Icon);
export const IconSend = makeIcon(SentIcon);
export const IconBookmark = makeIcon(Bookmark01Icon);
export const IconClose = makeIcon(Cancel01Icon);
export const IconChevronLeft = makeIcon(ArrowLeft01Icon);
export const IconChevronRight = makeIcon(ArrowRight01Icon);
export const IconRefresh = makeIcon(RefreshIcon);
export const IconExternal = makeIcon(ArrowUpRight01Icon);
export const IconCopy = makeIcon(Copy01Icon);
export const IconCheck = makeIcon(Tick02Icon);
export const IconPlus = makeIcon(PlusSignIcon);
export const IconTrash = makeIcon(Delete02Icon);
export const IconBell = makeIcon(Notification01Icon);
export const IconDownload = makeIcon(Download01Icon);
export const IconKey = makeIcon(Key01Icon);
export const IconSpark = makeIcon(SparklesIcon);
export const IconShield = makeIcon(SecurityCheckIcon);
export const IconInfo = makeIcon(InformationCircleIcon);
export const IconWifiOff = makeIcon(WifiDisconnected01Icon);
export const IconInstall = makeIcon(SmartPhone01Icon);
