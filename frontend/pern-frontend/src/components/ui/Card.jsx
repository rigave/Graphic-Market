export default function Card({ className = "", children, ...props }) {
  return (
    <div className={`card min-w-0 p-5 ${className}`} {...props}>
      {children}
    </div>
  );
}
