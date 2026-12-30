import UpperBar from "./components/UpperBar";
import Workspace from "./components/Workspace";
import { workspaceMock } from "./mocks/mocks";

export default function App() {
  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden rounded-b-lg rounded-t-lg">
      <UpperBar />
      <main className="flex-1 min-h-0">
        <Workspace workspace={workspaceMock} />
      </main>
    </div>
  )
}