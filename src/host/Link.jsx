import { navigate } from "./router.js";

// A link that changes the page without reloading (Ctrl/Cmd-click still opens a tab).
export default function Link({ to, children, ...rest }) {
  function onClick(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }
  return (
    <a href={to} onClick={onClick} {...rest}>
      {children}
    </a>
  );
}
