import scrollama from "https://cdn.jsdelivr.net/npm/scrollama@3.2.0/+esm";

let data = [];
let commits = [];
let xScale, yScale;
let commitProgress = 100;
let timeScale;
let commitMaxTime;

async function loadData() {
    try {
        data = await d3.csv('./loc.csv', (row) => ({
            ...row,
            line: Number(row.line),
            depth: Number(row.depth),
            length: Number(row.length),
            date: new Date(row.date + 'T00:00' + row.timezone),
            datetime: new Date(row.datetime)
        }));

        if (data.length === 0) throw new Error("CSV empty");

        commits = d3.groups(data, (d) => d.commit).map(([commit, lines]) => {
            let first = lines[0];
            let total = lines.length;
            let { author, date, time, timezone, datetime } = first;
            return {
                id: commit,
                url: 'https://github.com/AmruthaPotluri/portfolio/commit/' + commit,
                author,
                date,
                time,
                timezone,
                datetime,
                hourFrac: datetime.getHours() + datetime.getMinutes() / 60,
                totalLines: total,
                lines: lines,
            };
        }).sort((a, b) => a.datetime - b.datetime);

        timeScale = d3.scaleTime()
            .domain(d3.extent(commits, d => d.datetime))
            .range([0, 100]);

        // Start App
        createScatterPlot();
        
        // Initial filter
        commitMaxTime = timeScale.invert(commitProgress);
        filterCommitsByTime();

    } catch (error) {
        console.error(error);
        document.body.innerHTML = `<h1 style="color:red">Error: ${error.message}</h1>`;
    }
}

function createScatterPlot() {
    const width = 1000;
    const height = 600;
    const margin = { top: 10, right: 10, bottom: 30, left: 20 };

    const svg = d3.select('#chart').append('svg')
        .attr('viewBox', `0 0 ${width} ${height}`)
        .style('overflow', 'visible');

    xScale = d3.scaleTime()
        .domain(d3.extent(commits, (d) => d.datetime))
        .range([margin.left, width - margin.right])
        .nice();

    yScale = d3.scaleLinear().domain([0, 24]).range([height - margin.bottom, margin.top]);

    svg.append('g').attr('class', 'gridlines')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(yScale).tickFormat('').tickSize(-width));

    svg.append('g').attr('class', 'x-axis')
        .attr('transform', `translate(0, ${height - margin.bottom})`);

    svg.append('g').attr('class', 'y-axis')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(yScale).tickFormat((d) => String(d % 24).padStart(2, '0') + ':00'));

    svg.append('g').attr('class', 'dots');

    // Attach Slider Event
    document.getElementById('commit-progress').addEventListener('input', (event) => {
        commitProgress = Number(event.target.value);
        commitMaxTime = timeScale.invert(commitProgress);
        filterCommitsByTime();
    });
}

function filterCommitsByTime() {
    const filteredCommits = commits.filter((d) => d.datetime <= commitMaxTime);

    document.getElementById('commit-time').textContent = commitMaxTime.toLocaleString(undefined, {
        dateStyle: "long",
        timeStyle: "short"
    });

    updateScatterPlot(filteredCommits);
    updateFileVisualization(filteredCommits);
    renderStats(filteredCommits);
}

function updateScatterPlot(filteredCommits) {
    const svg = d3.select('svg');
    if (filteredCommits.length > 0) {
        xScale.domain(d3.extent(filteredCommits, (d) => d.datetime));
    }
    const xAxis = d3.axisBottom(xScale);
    svg.select('.x-axis').call(xAxis);

    const rScale = d3.scaleSqrt().domain(d3.extent(commits, d => d.totalLines)).range([2, 30]);

    svg.select('g.dots').selectAll('circle')
        .data(filteredCommits, d => d.id)
        .join('circle')
        .attr('cx', d => xScale(d.datetime))
        .attr('cy', d => yScale(d.hourFrac))
        .attr('r', d => rScale(d.totalLines))
        .attr('fill', 'steelblue')
        .style('fill-opacity', 0.7);
}

function updateFileVisualization(filteredCommits) {
    const lines = filteredCommits.flatMap((d) => d.lines);
    let files = d3.groups(lines, (d) => d.file)
        .map(([name, lines]) => ({ name, lines }))
        .sort((a, b) => b.lines.length - a.lines.length);

    const fileTypeColors = d3.scaleOrdinal(d3.schemeTableau10);

    d3.select('#files').selectAll('div')
        .data(files, d => d.name)
        .join(
            enter => enter.append('div').call(div => {
                div.append('dt').html(d => `<code>${d.name}</code><small>${d.lines.length} lines</small>`);
                div.append('dd');
            }),
            update => update.call(div => {
                div.select('small').text(d => `${d.lines.length} lines`);
            })
        )
        .select('dd').selectAll('div')
        .data(d => d.lines)
        .join('div')
        .attr('class', 'loc')
        .style('--color', d => fileTypeColors(d.type));
}

function renderStats(filteredCommits) {
    const lines = filteredCommits.flatMap(d => d.lines);
    const totalLOC = lines.length;
    const numFiles = d3.group(lines, d => d.file).size;
    const maxDepth = d3.max(lines, d => d.depth) || 0;
    const longestLine = d3.max(lines, d => d.length) || 0;

    const statsData = [
        { label: 'Commits', value: filteredCommits.length },
        { label: 'Files', value: numFiles },
        { label: 'Total LOC', value: totalLOC },
        { label: 'Max Depth', value: maxDepth },
        { label: 'Longest Line', value: longestLine }
    ];
    const dl = d3.select('#stats');
    dl.selectAll('div').remove();

    const statItems = dl.selectAll('div')
        .data(statsData)
        .join('div');

    statItems.append('dt').text(d => d.label);
    statItems.append('dd').text(d => d.value);
}

loadData();