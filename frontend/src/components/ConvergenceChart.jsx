
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function ConvergenceChart({
  convergence = [],
  stations = [],
  cycleTime = 0,
  workers = {},
}) {
  const stationData = stations.map((station) => ({
    station: `Station ${station.index}`,
    load: Number(station.load || 0),
    idle: Number(station.idle || 0),
    cycleTime: Number(cycleTime || 0),
  }));

  const workerData =
    workers?.workload_per_worker != null
      ? [{
          name: "Average workload",
          workload: Number(workers.workload_per_worker),
        }]
      : [];

  return (
    <div className="space-y-6">
      <section className="rounded border bg-white p-4">
        <h2 className="mb-2 font-semibold">GA Convergence</h2>
        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <LineChart data={convergence}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="generation" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line dataKey="best_fitness" name="Best" />
              <Line dataKey="avg_fitness" name="Average" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded border bg-white p-4">
        <h2 className="mb-2 font-semibold">Workload vs Cycle Time</h2>
        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={stationData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="station" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="load" name="Workload" fill="#2563eb" />
              <Line dataKey="cycleTime" name="Cycle Time" stroke="#dc2626" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded border bg-white p-4">
        <h2 className="mb-2 font-semibold">Idle Time per Station</h2>
        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={stationData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="station" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="idle" name="Idle Time (min)" fill="#f59e0b" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded border bg-white p-4">
        <h2 className="mb-2 font-semibold">Worker Workload</h2>
        <p className="mb-3 text-sm text-slate-500">
          Workers: {workers?.count ?? 0}
        </p>
        <div style={{ width: "100%", height: 260 }}>
          {workerData.length > 0 ? (
            <ResponsiveContainer>
              <BarChart data={workerData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="workload" name="Average workload" fill="#16a34a" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p>Worker workload data is not available.</p>
          )}
        </div>
      </section>
    </div>
  );
}
