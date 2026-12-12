import { Link } from 'react-router-dom';

export function Brand() {
  return <Link to="/" className="brand" aria-label="StoneForm home">
    <svg viewBox="0 0 42 38" width="38" height="35" fill="currentColor" aria-hidden="true">
      <path d="M21 1 41 10.5 21 20 1 10.5Z" />
      <path d="m1 18.7 5.8-2.8L21 22.7l14.2-6.8 5.8 2.8-20 9.5Z" />
      <path d="m1 27 5.8-2.8L21 31l14.2-6.8L41 27l-20 9.5Z" />
    </svg>
    <span>StoneForm</span>
  </Link>;
}
