
export default function UDiagram({ solution, cycleTime }) {
  const stations = solution?.stations || [];

  if (!stations.length) {
    return (
      <section className="rounded border bg-white p-4">
        <h2 className="mb-2 font-semibold">U-Shaped Line Diagram</h2>
        <p className="text-sm text-slate-500">
          No station data available.
        </p>
      </section>
    );
  }

  const leftCount = Math.ceil(stations.length / 2);
  const rightCount = stations.length - leftCount;
  const maxCount = Math.max(leftCount, rightCount, 1);

  const height = maxCount * 110 + 100;

  const positions = stations.map((station, index) => {
    if (index < leftCount) {
      return {
        x: 65,
        y: 45 + (maxCount - leftCount) * 55 + index * 110,
      };
    }

    const rightIndex = index - leftCount;

    return {
      x: 390,
      y:
        45 +
        (maxCount - rightCount) * 55 +
        (rightCount - 1 - rightIndex) * 110,
    };
  });

  return (
    <section className="rounded border bg-white p-4">
      <h2 className="mb-2 text-lg font-semibold">
        U-Shaped Line Diagram
      </h2>

      <p className="mb-4 text-sm text-slate-500">
        Production line station layout
      </p>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 620 ${height}`}
          width="100%"
          style={{ minWidth: "480px" }}
        >
          <path
            d={`M 155 85
                V ${height - 65}
                H 455
                V 85`}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <text x="155" y="25" fontSize="13" fill="#64748b">
            START
          </text>

          <text x="455" y="25" fontSize="13" fill="#64748b">
            END
          </text>

          {stations.map((station, index) => {
            const position = positions[index];
            const tasks = station.tasks || [];

            return (
              <g key={index}>
                <rect
                  x={position.x}
                  y={position.y}
                  width="165"
                  height="75"
                  rx="9"
                  fill="#f8fafc"
                  stroke="#334155"
                  strokeWidth="2"
                />

                <text
                  x={position.x + 82}
                  y={position.y + 20}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="bold"
                  fill="#0f172a"
                >
                  Station {index + 1}
                </text>

                <text
                  x={position.x + 82}
                  y={position.y + 40}
                  textAnchor="middle"
                  fontSize="12"
                  fill="#334155"
                >
                  {tasks.map((task) =>
                    `${task.name} (${task.side || "N/A"})`
                  ).join(", ")}
                </text>

                <text
                  x={position.x + 82}
                  y={position.y + 60}
                  textAnchor="middle"
                  fontSize="12"
                  fill="#2563eb"
                >
                  Load: {Number(station.load || 0).toFixed(1)} min
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="mt-3 text-sm text-slate-500">
        Cycle time: {cycleTime} min
      </p>

      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <span>Front: Front side tasks</span>
        <span>Back: Back side tasks</span>
      </div>
    </section>
  );
}
