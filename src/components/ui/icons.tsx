"use client";

import type { ComponentProps } from "react";
import {
  IconAdjustmentsHorizontal,
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconArchive,
  IconArrowDown,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUp,
  IconArrowUpRight,
  IconClock,
  IconBold,
  IconBulb,
  IconCalendarEvent,
  IconBell,
  IconCheck,
  IconPaperclip,
  IconSparkles,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCode,
  IconColumns,
  IconCopy,
  IconDatabase,
  IconDots,
  IconDotsVertical,
  IconDownload,
  IconFileText,
  IconFocusCentered,
  IconGripVertical,
  IconH1,
  IconH2,
  IconH3,
  IconH4,
  IconHighlight,
  IconList,
  IconLock,
  IconLogout,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconLayoutDistributeHorizontal,
  IconListNumbers,
  IconPalette,
  IconHistory,
  IconHome,
  IconInfoCircle,
  IconItalic,
  IconLanguage,
  IconLink,
  IconMathFunction,
  IconMaximize,
  IconMenu2,
  IconMessageCircle,
  IconMoon,
  IconMoodSmile,
  IconPhoto,
  IconPlus,
  IconPuzzle,
  IconQuote,
  IconRotateClockwise,
  IconSearch,
  IconSettings,
  IconShare,
  IconShield,
  IconSitemap,
  IconSquareCheck,
  IconStar,
  IconStrikethrough,
  IconSun,
  IconTrash,
  IconTypography,
  IconUnderline,
  IconUpload,
  IconUser,
  IconX,
  type TablerIcon,
} from "@tabler/icons-react";

type IconProps = ComponentProps<TablerIcon>;

/**
 * One icon set (Tabler) for the whole app, with a shared stroke weight.
 * Aliases keep call sites readable and make future set swaps a one-file change.
 */
function icon(Component: TablerIcon) {
  const Wrapped = ({ stroke = 1.75, ...props }: IconProps) => (
    <Component stroke={stroke} {...props} />
  );
  Wrapped.displayName = `Icon(${Component.displayName ?? "tabler"})`;
  return Wrapped;
}

/** 双箭头没有 Tabler 对应形状（相背/相对），按 Lucide 几何补齐。 */
function strokeIcon(paths: string[], displayName: string) {
  const Wrapped = ({ stroke = 1.75, size = 24, ...props }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
  Wrapped.displayName = displayName;
  return Wrapped;
}

/** 定位：单圆环 + 实心中心点（Tabler 自带圆点在 15px 下过小）。 */
function DotTargetIcon({ stroke = 1.75, size = 24, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}
DotTargetIcon.displayName = "DotTargetIcon";

export const AlignLeft = icon(IconAlignLeft);
export const AlignCenter = icon(IconAlignCenter);
export const AlignRight = icon(IconAlignRight);
export const Home = icon(IconHome);
export const House = Home;
export const Search = icon(IconSearch);
export const MagnifyingGlass = Search;
export const Plus = icon(IconPlus);
export const Puzzle = icon(IconPuzzle);
export const Star = icon(IconStar);
export const Calendar = icon(IconCalendarEvent);
export const CalendarDays = Calendar;
export const CalendarDots = Calendar;
export const FileText = icon(IconFileText);
export const Settings = icon(IconSettings);
export const GearSix = Settings;
export const ChevronLeft = icon(IconChevronLeft);
export const ChevronRight = icon(IconChevronRight);
export const ChevronDown = icon(IconChevronDown);
export const ChevronsUpDown = strokeIcon(
  ["m7 9 5-5 5 5", "m7 15 5 5 5-5"],
  "ChevronsUpDown",
);
export const ChevronsDownUp = strokeIcon(
  ["m7 4 5 5 5-5", "m7 20 5-5 5 5"],
  "ChevronsDownUp",
);
export const X = icon(IconX);
export const Close = X;
export const Check = icon(IconCheck);
export const Copy = icon(IconCopy);
export const Columns = icon(IconColumns);
export const Trash = icon(IconTrash);
export const Upload = icon(IconUpload);
export const Trash2 = Trash;
export const Database = icon(IconDatabase);
export const Info = icon(IconInfoCircle);
export const Sliders = icon(IconAdjustmentsHorizontal);
export const SlidersHorizontal = Sliders;
export const Type = icon(IconTypography);
export const TextAa = Type;
export const TextT = Type;
export const Formula = icon(IconMathFunction);
export const Sitemap = icon(IconSitemap);
export const DistributeHorizontal = icon(IconLayoutDistributeHorizontal);
export const Locate = icon(IconFocusCentered);
export const Target = DotTargetIcon;
export const ArrowUp = icon(IconArrowUp);
export const ArrowLeft = icon(IconArrowLeft);
export const ArrowRight = icon(IconArrowRight);
export const ArrowUpRight = icon(IconArrowUpRight);
export const Clock = icon(IconClock);
export const ArrowDown = icon(IconArrowDown);
export const Archive = icon(IconArchive);
export const User = icon(IconUser);
export const GripVertical = icon(IconGripVertical);
export const DotsSixVertical = GripVertical;
export const RotateCcw = icon(IconRotateClockwise);
export const ArrowCounterClockwise = RotateCcw;
export const Download = icon(IconDownload);
export const Fullscreen = icon(IconMaximize);
export const Link = icon(IconLink);
export const Link2 = Link;
export const LinkSimple = Link;
export const MessageSquare = icon(IconMessageCircle);
export const Message = MessageSquare;
export const Menu = icon(IconMenu2);
export const ChatCircle = MessageSquare;
export const History = icon(IconHistory);
export const ClockCounterClockwise = History;
export const Share2 = icon(IconShare);
export const Share = Share2;
export const ShareNetwork = Share2;
export const Smile = icon(IconMoodSmile);
export const Smiley = Smile;
export const Image = icon(IconPhoto);
export const More = icon(IconDots);
export const MoreVertical = icon(IconDotsVertical);
export const MoreHorizontal = More;
export const DotsThree = More;
export const Lightbulb = icon(IconBulb);
export const Bulb = Lightbulb;
export const Heading1 = icon(IconH1);
export const Heading2 = icon(IconH2);
export const Heading3 = icon(IconH3);
export const Heading4 = icon(IconH4);
export const PanelLeftClose = icon(IconLayoutSidebarLeftCollapse);
export const PanelLeftOpen = icon(IconLayoutSidebarLeftExpand);
export const ListBullet = icon(IconList);
export const ListNumbers = icon(IconListNumbers);
export const Palette = icon(IconPalette);
export const TextHOne = Heading1;
export const TextHTwo = Heading2;
export const Quote = icon(IconQuote);
export const Quotes = Quote;
export const CheckSquare = icon(IconSquareCheck);
export const SquareCheck = CheckSquare;
export const Bold = icon(IconBold);
export const Italic = icon(IconItalic);
export const Language = icon(IconLanguage);
export const Underline = icon(IconUnderline);
export const Highlighter = icon(IconHighlight);
export const Strikethrough = icon(IconStrikethrough);
export const Code2 = icon(IconCode);
export const Code = Code2;
export const Moon = icon(IconMoon);
export const Shield = icon(IconShield);
export const Lock = icon(IconLock);
export const Bell = icon(IconBell);
export const Paperclip = icon(IconPaperclip);
export const Sparkles = icon(IconSparkles);
export const Sun = icon(IconSun);
export const Logout = icon(IconLogout);
