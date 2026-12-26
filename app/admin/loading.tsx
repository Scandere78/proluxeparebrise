export default function AdminLoading() {
  return (
    <div aria-busy className="loading-late">
      <span className="sr-only">Chargement</span>
      <div className="h-9 w-56 rounded bg-mist" />
      <div className="mt-12 h-40 rounded-tile bg-mist" />
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="mt-3 h-16 rounded bg-mist" />
      ))}
    </div>
  );
}
