import numeral from 'numeral';
import tokens from '@/theme/tokens.json';

const fontFamily = 'inherit';

/** Categorical colors, assigned in this order and never cycled. */
export const seriesColors = [tokens['series-1'], tokens['series-2'], tokens['series-3'], tokens['series-4']];

/// Price Chart config
export const getMarketPriceChartConfig = (categories: string[]) => {
  return {
    chart: {
      fontFamily,
      redrawOnParentResize: true,
      width: '100%',
      parentHeightOffset: 0,
      toolbar: { show: false },
    },
    tooltip: {
      theme: 'dark',
      shared: false,
    },
    dataLabels: { enabled: false },
    stroke: {
      // show: false,
      curve: 'smooth',
      width: 1.5,
    },
    legend: {
      position: 'top',
      horizontalAlign: 'left',

      labels: { colors: tokens.muted },
      markers: {
        offsetY: 1,
        offsetX: -3,
      },
      itemMargin: {
        vertical: 3,
        horizontal: 10,
      },
    },

    colors: [tokens['series-1']],
    fill: {
      opacity: 0.5,
      type: 'gradient',
    },
    grid: {
      show: true,
      borderColor: tokens.line,
      xaxis: {
        lines: { show: true },
      },
    },
    yaxis: {
      labels: {
        style: { colors: tokens.muted },
        formatter: function (value: string) {
          const pattern = Number(value) > 0.01 ? '0.0[0]a' : '0.00[000]';
          return numeral(value).format(pattern);
        },
      },
    },
    xaxis: {
      type: 'datetime',
      axisBorder: { show: false },

      axisTicks: { color: tokens.line },
      crosshairs: {
        stroke: { color: tokens.line },
      },
      labels: {
        style: { colors: tokens.muted },
      },
      categories,
    },
  };
};

/** The first slices get the series colors; any further ones share the neutral "other" gray. */
function donutColors(count: number) {
  return Array.from({ length: Math.max(count, 1) }, (_, i) => seriesColors[i] ?? tokens.muted);
}

export const getDonutChartConfig = (labels: string[]) => {
  return {
    chart: { fontFamily },
    // a gap in the card color keeps neighbouring slices apart
    stroke: { width: 2, colors: [tokens.card] },
    labels,
    colors: donutColors(labels?.length ?? 0),
    dataLabels: {
      enabled: true,
      formatter: (val: string) => `${parseInt(val, 10)}%`,
    },
    legend: {
      position: 'bottom',
      markers: { offsetX: -3 },
      labels: { colors: tokens.muted },
      itemMargin: {
        vertical: 3,
        horizontal: 10,
      },
    },
    plotOptions: {
      pie: {
        donut: {
          labels: {
            show: true,
            name: {
              fontSize: '1.5rem',
            },
            value: {
              fontSize: '1.5rem',
              color: tokens.muted,
              formatter: (val: string) => `${parseInt(val, 10)}`,
            },
            total: {
              show: false,
              fontSize: '1.5rem',
              // label: 'Operational',
              // formatter: () => '31%',
              color: tokens.main,
            },
          },
        },
      },
    },
    responsive: [
      {
        breakpoint: 992,
        options: {
          chart: {
            height: 380,
          },
          legend: {
            position: 'bottom',
          },
        },
      },
      {
        breakpoint: 576,
        options: {
          chart: {
            height: 320,
          },
          plotOptions: {
            pie: {
              donut: {
                labels: {
                  show: true,
                  name: {
                    fontSize: '1rem',
                  },
                  value: {
                    fontSize: '1rem',
                  },
                  total: {
                    fontSize: '1rem',
                  },
                },
              },
            },
          },
        },
      },
    ],
  };
};
