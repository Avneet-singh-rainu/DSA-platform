import { useEffect } from "react";
import { useLocation } from "react-router-dom";

// Reset the window scroll whenever the route changes so opening a topic or a
// menu link always starts the reader at the top of the page.
const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
};

export default ScrollToTop;
