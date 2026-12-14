import Link from "next/link";
import { PublicBar } from "@/components/public-bar";

export default function NotFound() {
  return (
    <>
      <PublicBar />
      <main className="public-main">
        <div className="panel panel-pad wrap stack">
          <p className="kicker">404</p>
          <h1>That page is off the map</h1>
          <p className="lede">The floor you asked for is not part of the forum.</p>
          <Link href="/" className="btn btn-primary">
            Back to the door
          </Link>
        </div>
      </main>
    </>
  );
}
