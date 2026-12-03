import { resolveAssetUrl } from "../../utils/assets";

export default function Avatar({
  url,
  name,
  email,
  className = "h-10 w-10",
  rounded = "rounded-full",
  alt = "",
}) {
  const src = resolveAssetUrl(url);

  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={`${className} ${rounded} object-cover active:opacity-90`}
      />
    );
  }

  const initial = (name || email || "?").trim().charAt(0).toUpperCase() || "?";

  return (
    <span
      className={`${className} ${rounded} grid select-none place-items-center bg-brand-100 font-semibold text-brand-700 active:opacity-90`}
      aria-hidden
    >
      {initial}
    </span>
  );
}
