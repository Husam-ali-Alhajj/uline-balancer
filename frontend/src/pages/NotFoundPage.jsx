import Button from "../components/ui/Button.jsx";
import Message from "../components/ui/Message.jsx";

export default function NotFoundPage() {
  return (
    <main>
      <Message title="Page not found" className="max-w-2xl" actions={<Button variant="primary" to="/balance">Balance a line</Button>}>
        There is no page at this address.
      </Message>
    </main>
  );
}
