const bodyParser = require('body-parser')
const express = require('express')
const moment = require('moment')
const apiZap =  `https://api.z-api.io/instances/3B80290D5A60D07A7F1FCE30926D4D6E/token/6CA1C1553951E62A5FFFBFFA/send-messages?cliente`
const schedule = require('../models/schedule')
const user = require('../models/user')
const holiday = require('../models/holiday')
const axios = require('axios')
const router = express.Router()

const SLOT_MINUTES = 40
// Escala especial de fim de ano.
// Deixe false para usar a escala padrão da barbearia.
const IS_DEZEMBRO = true

const BUSINESS_HOURS = [
  '09:20:00', '10:00:00', '10:40:00', '11:20:00', '12:00:00',
  '14:00:00', '14:40:00', '15:20:00', '16:00:00', '16:40:00',
  '17:20:00', '18:00:00', '18:40:00', '19:20:00', '20:00:00'
]
const SATURDAY_HOURS = [
  '08:00:00', '08:40:00', '09:20:00', '10:00:00', '10:40:00',
  '11:20:00', '12:00:00', '12:40:00', '13:20:00', '14:00:00',
  '14:40:00', '15:20:00', '16:00:00', '16:40:00'
]
const STANDARD_WORKING_DAYS = new Set([2, 3, 4, 5, 6])
const hours = BUSINESS_HOURS.map(value => ({ disabled: false, value }))
const hourSabado = SATURDAY_HOURS.map(value => ({ disabled: false, value }))

// Adicione aqui os dias/horários da escala de fim de ano quando ela for definida.
// A chave deve estar no formato YYYY-MM-DD. Um array vazio representa dia fechado.
// Exemplo: '2026-12-24': ['09:20:00', '10:00:00']
const DECEMBER_SCHEDULE = {
  '2026-12-19': BUSINESS_HOURS,
  '2026-12-20': SATURDAY_HOURS,
  '2026-12-21': BUSINESS_HOURS,
  '2026-12-24': [],
  '2026-12-25': [],
  '2026-12-26': BUSINESS_HOURS,
  '2026-12-27': SATURDAY_HOURS,
  '2026-12-28': BUSINESS_HOURS,
  '2026-12-30': [],
  '2026-12-31': [],
  '2027-01-01': [],
  '2027-01-02': []
}

function timeToMinutes(value) {
  const [hour = 0, minute = 0] = String(value).split(':').map(Number)
  return (hour * 60) + minute
}

function minutesToHourValue(minutes) {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`
}

function normalizeHourValue(value) {
  const [hour = '00', minute = '00'] = String(value || '').split(':')
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}:00`
}

function isContiguousBusinessSlot(startValue, durationSlots, businessHours = BUSINESS_HOURS) {
  const start = timeToMinutes(startValue)
  return Array.from({ length: durationSlots }, (_, index) =>
    businessHours.includes(minutesToHourValue(start + (index * SLOT_MINUTES)))
  ).every(Boolean)
}

function getStandardHours(dayOfWeek) {
  if (!STANDARD_WORKING_DAYS.has(dayOfWeek)) return []
  return dayOfWeek === 6 ? SATURDAY_HOURS : BUSINESS_HOURS
}

function getScheduleDateKey(date) {
  return moment(date).format('YYYY-MM-DD')
}

function getHoursForDate(date) {
  const dayOfWeek = date.getDay()
  const standardHours = getStandardHours(dayOfWeek)

  if (!IS_DEZEMBRO) return standardHours

  const dateKey = getScheduleDateKey(date)
  if (Object.prototype.hasOwnProperty.call(DECEMBER_SCHEDULE, dateKey)) {
    return DECEMBER_SCHEDULE[dateKey]
  }

  // Enquanto a escala especial não tiver uma regra para o dia, mantém o padrão.
  return standardHours
}

function getDurationSlots(booking) {
  return Number(booking && booking.typeCut && booking.typeCut.time) === 2 ? 2 : 1
}

function isPastHour(dateBase, hourValue, now = new Date()) {
  const [h, m = 0, s = 0] = String(hourValue).split(':').map(Number)
  const slot = new Date(dateBase)
  slot.setHours(h || 0, m || 0, s || 0, 0)
  return slot.getTime() <= now.getTime()
}


// router.get('/schedule-hours/:date', async (req, res) => {
//   try {
//     const schedules = await schedule.find();
//     const holidays = await holiday.find();

//     const strData = moment(req.params.date).format('DD/MM/YYYY');
//     const partesData = strData.split('/');
//     const data = new Date(partesData[2], partesData[1] - 1, partesData[0]);

//     const isDecember = data.getMonth() === 11; // Dezembro
//     const dayOfMonth = data.getDate();
//     const dayOfWeek = data.getDay();

//     const filterDate = schedules.filter(el =>
//       moment(el.date).format('DD/MM/YYYY') === moment(req.params.date).format('DD/MM/YYYY')
//     );

//     const hoursSelected = dayOfWeek === 6 && dayOfMonth !== 21 && dayOfMonth !== 28 ? hourSabado : hours;

//     const setHours = hoursSelected.map((hour,index) => {
//       const [hourPart, minutePart] = hour.value.split(':').map(Number); // Extrai hora e minuto
//       const hourFmt = hourPart + minutePart / 60; // Formato decimal

//       const currentHour = new Date().getHours();
//       const currentMinute = new Date().getMinutes();
//       const currentDay = new Date().getDate();
//       // const isPast = dayOfMonth > &&currentHour > hourPart || (currentHour === hourPart && currentMinute >= minutePart);

//       const filterDisabled = filterDate.some(date => date.hour === hour.value);

//       const holidayDisabled = holidays
//         .filter(holiday => moment(holiday.date).format('DD/MM/YYYY') === strData)
//         .some(holiday => {
//           const [startHour, startMinute] = holiday.inicio.split(':').map(Number);
//           const [endHour, endMinute] = holiday.fim.split(':').map(Number);
//           const start = startHour + startMinute / 60;
//           const end = endHour + endMinute / 60;

//           return hourFmt > start && hourFmt < end;
//         });

//         const time = index !== 0 ? filterDate.filter(date => hoursSelected[index-1].value === date.hour):[]
//         const date = index !== 0? filterDate.filter(date => hoursSelected[index-1].value === date.hour).length > 0?
        
//         filterDate.filter(date => hoursSelected[index-1].value === date.hour)[0].typeCut.time:0:0
  

      
//       if (isDecember) {
//         // Exceções para certos dias de dezembro
//         if ([17, 18, 19, 20, 21].includes(dayOfMonth)) {
//           // Habilita horários das 9:30 até as 23h nos dias de 17 a 21/12
//           if (hourFmt >= 9.5 && hourFmt <= 23) {
//             hour.text = hourFmt;
//             hour.disabled = false;
//           } else {
//             hour.text = hourFmt;
//             hour.disabled = true;
//           }
//         } else if (dayOfMonth === 22) {
//           // Habilita horários das 10h até as 18h no dia 22/12
//           if (hourFmt >= 10 && hourFmt <= 18) {
//             hour.text = hourFmt;
//             hour.disabled = false;
//           } else {
//             hour.text = hourFmt;
//             hour.disabled = true;
//           }
//         } else if (dayOfMonth === 23) {
//           // Habilita horários das 9:30 até as 23h no dia 23/12
//           if (hourFmt >= 9.5 && hourFmt <= 23) {
//             hour.text = hourFmt;
//             hour.disabled = false;
//           } else {
//             hour.text = hourFmt;
//             hour.disabled = true;
//           }
//         } else if (dayOfMonth === 24) {
//           // Habilita horários das 9:30 até as 12h no dia 24/12
//           if (hourFmt >= 9.5 && hourFmt <= 12) {
//             hour.text = hourFmt;
//             hour.disabled = false;
//           } else {
//             hour.text = hourFmt;
//             hour.disabled = true;
//           }
//         } else if ([26, 27, 28].includes(dayOfMonth)) {
//           // Habilita horários das 9:30 até as 23h de 26 a 28/12
//           if (hourFmt >= 9.5 && hourFmt <= 23) {
//             hour.text = hourFmt;
//             hour.disabled = false;
//           } else {
//             hour.text = hourFmt;
//             hour.disabled = true;
//           }
//         } else if (dayOfMonth === 29) {
//           // Habilita horários das 9:30 até as 18h no dia 29/12
//           if (hourFmt >= 9.5 && hourFmt <= 18) {
//             hour.text = hourFmt;
//             hour.disabled = false;
//           } else {
//             hour.text = hourFmt;
//             hour.disabled = true;
//           }
//         }

//         // Fechamento nos dias 25/12, 30/12, 31/12 e 01/01
//         if ([25, 30, 31, 1].includes(dayOfMonth)) {
//           hour.text = hourFmt;
//           hour.disabled = true; // Fechado nesses dias
//         }
//       }

//       return {
//         disabled:
//           filterDisabled || // Agendamento já feito
//           holidayDisabled || // Desabilitado por feriado
//           (date === 2 && time.length > 0 && hourFmt !== 14) 
//           (hour.disabled),
//            // Regras específicas para dezembro
//         value: hour.value,
//         text: { text: hour.text,filterDisabled,holidayDisabled,disabled: hour.disabled,value:hour.value,hourPart,minutePart,date: (date === 2 && time.length > 0 && hourFmt !== 14)}
//       };
//     });

//     return res.send(setHours);
//   } catch (err) {
//     console.error(err);
//     return res.status(500).send([]);
//   }
// });

router.get('/schedule-hours/:date', async (req, res) => {
  try {
    const schedules = await schedule.find()
    const strData = moment(req.params.date).format('DD/MM/YYYY')
    const partesData = strData.split("/")
    const data = new Date(partesData[2], partesData[1] - 1, partesData[0])

    const filterDate = schedules.filter(el => {
      return moment(el.date).format('DD/MM/YYYY') === strData
    })

    const holidays = await holiday.find()
    const configuredHours = getHoursForDate(data)
    const currentScheduleBookings = filterDate.filter((booking) =>
      configuredHours.includes(normalizeHourValue(booking.hour))
    )
    const hoursSelected = configuredHours.map(value => ({ disabled: false, value }))

    const now = new Date()
    const setHours = hoursSelected.map((hour) => {
      const filterDisabled = currentScheduleBookings.filter(date => normalizeHourValue(date.hour) === hour.value)
      const hourMinutes = timeToMinutes(hour.value)
      const occupiedByPreviousBooking = currentScheduleBookings.some((booking) => {
        const bookingStart = timeToMinutes(normalizeHourValue(booking.hour))
        const bookingEnd = bookingStart + (getDurationSlots(booking) * SLOT_MINUTES)
        return hourMinutes >= bookingStart && hourMinutes < bookingEnd
      })

      let holidayDisabled = { inicio: 0, fim: 0 }
      if (holidays.map((res) => moment(res.date).format('DD/MM/YYYY')).includes(strData)) {
        holidays.forEach((el) => {
          const inicio = timeToMinutes(el.inicio)
          const fim = timeToMinutes(el.fim)
          if (moment(el.date).format('DD/MM/YYYY') === strData) {
            holidayDisabled = {
              inicio: inicio > holidayDisabled.inicio || inicio === 0 ? inicio : holidayDisabled.inicio,
              fim: fim > holidayDisabled.fim ? fim : holidayDisabled.fim
            }
          }
        })
      }

      const isPast = isPastHour(data, hour.value, now)
      const isHolidayTime = hourMinutes >= holidayDisabled.inicio && hourMinutes < holidayDisabled.fim

      return {
        disabled:
          filterDisabled.length > 0 || // Já agendado neste horário
          occupiedByPreviousBooking || // Segundo slot de um serviço de 1h20
          hour.disabled ||
          isPast ||
          isHolidayTime,
        value: hour.value,
        text: hour.text,
        date: 0,
        time: [],
        holidayDisabled: holidayDisabled,
        filterDisabled: filterDisabled,
        hourDisabled: hour,
        data: data,
        isPast,
        hourFmt: hourMinutes,
        afterHours: false,
        hoursSelected
      }
    })

    return res.send(setHours)
  } catch (err) {
    console.log(err)
    return res.send([])
  }
})



//return all schedules
router.get('/schedule', async (req, res) => {
  try {
    const schedules = await schedule.find()

    return res.send(schedules)
  } catch (err) {
    console.log(err)
    res.status(400).send(err)
  }
})

//return all schedules
router.get('/schedules-by-user/:user', async (req, res) => {
  try {
    const schedules = await schedule.find()
    const userReq = req.params.user
    const filters = req.query
    if (userReq === '(12)34567-8910') {
      if (filters) {
        return res.send(schedules.map((el) => {
          el.date = moment(el.date).format('DD/MM/YYYY')
          return el
        }).filter((filt) => {
          if (filters.search) {
            return (filt.user.name.toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
              || filt.user.phone.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
              || filt.typeCut.title.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
              || filt.typeCut.price.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, "")))
              || filt.id.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                    .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
          } else {
            return true
          }

        }).filter(filt2 => {
          if (filters.inicio) {
            const dateFormat = filt2.date.split('/')
            const date = new Date(dateFormat[2] + '-' + dateFormat[1] + '-' + dateFormat[0]).getTime()

            return (
              date >= new Date(filters.inicio).getTime()
              && date <= new Date(filters.fim).getTime()
            )
          } else {
            return true
          }

        })
        )
      } else {
        return res.send(schedules.map((el) => {
          el.date = moment(el.date).format('DD/MM/YYYY')
          return el
        }))
      }
      return
    } else {
      const scheduleByUser = schedules.filter(el => {
        return el.user.phone === userReq
      }).map((el) => {
        el.date = moment(el.date).format('DD/MM/YYYY')
        return el
      })
      if (scheduleByUser.length > 0) {
        return res.send(scheduleByUser)
      } else {
        return res.status(404).send('Não existem agendamento cadastrados para este usuário')
      }
    }

  } catch (err) {
    console.log(err)
    res.status(400).send(err)
  }
})

router.get('/schedules-by-id/:id', async (req, res) => {
  try {
    const schedules = await schedule.find()
    const userReq = req.params.id
    const filters = req.query
    if (userReq === '12345678910') {
      if (filters) {
        return res.send(schedules.map((el) => {
          el.date = moment(el.date).format('DD/MM/YYYY')
          return el
        }).filter((filt) => {
          if (filters.search) {
            return (filt.user.name.toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
              || filt.user.phone.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
              || filt.typeCut.title.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
              || filt.typeCut.price.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, "")))
          || filt.id.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                    .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
          } else {
            return true
          }

        }).filter(filt2 => {
          if (filters.inicio) {
            const dateFormat = filt2.date.split('/')
            const date = new Date(dateFormat[2] + '-' + dateFormat[1] + '-' + dateFormat[0]).getTime()

            return (
              date >= new Date(filters.inicio).getTime()
              && date <= new Date(filters.fim).getTime()
            )
          } else {
            return true
          }

        })
        )
      } else {
        return res.send(schedules.map((el) => {
          el.date = moment(el.date).format('DD/MM/YYYY')
          return el
        }))
      }
    } else {
      const scheduleByUser = schedules.filter(el => {
        return el.id === userReq
      }).map((el) => {
        el.date = moment(el.date).format('DD/MM/YYYY')
        return el
      })
      if (scheduleByUser.length > 0) {
        return res.send(scheduleByUser)
      } else {
        return res.status(404).send('Não existem agendamento cadastrados para este usuário')
      }
    }

  } catch (err) {
    console.log(err)
    res.status(400).send(err)
  }
})

const phoneHook = 'https://hook.us1.make.com/wkwqejgw51h3j4u3d3ec8cm7yrybbacs'

router.post('/check-phone', async (req, res) => {
  try {
    const phone = req.body && req.body.phone
    if (!phone) return res.json(false)

    const response = await axios.post(phoneHook, { phone }, {
      timeout: 20000,
      responseType: 'text',
      validateStatus: () => true,
      headers: { 'Content-Type': 'application/json' },
    })

    if (response.status >= 400) return res.status(response.status).json(false)

    let body = response.data
    try {
      body = JSON.parse(body)
    } catch (err) {
      body = response.data
    }

    const valid = body !== false && body !== 'false' && body !== '' && body != null
    return res.json(valid ? body : false)
  } catch (err) {
    console.log(err)
    return res.status(502).json(false)
  }
})

router.post('/schedule', async (req, res) => {
  try {
    const scheduleList = await schedule.find()

    const bookingMoment = moment(req.body.date)
    const requestedHour = normalizeHourValue(req.body.hour)
    const durationSlots = getDurationSlots(req.body)
    const bookingDate = bookingMoment.toDate()

    if (!bookingMoment.isValid() || !req.body.hour) {
      return res.status(400).send('Data e horário são obrigatórios')
    }

    const businessHours = getHoursForDate(bookingDate)
    if (businessHours.length === 0) {
      return res.status(400).send('A barbearia não funciona neste dia')
    }

    if (!businessHours.includes(requestedHour) || !isContiguousBusinessSlot(requestedHour, durationSlots, businessHours)) {
      return res.status(400).send('O serviço não cabe neste horário')
    }

    if (isPastHour(bookingDate, requestedHour)) {
      return res.status(400).send('Não é possível agendar um horário que já passou')
    }

    const requestedStart = timeToMinutes(requestedHour)
    const requestedEnd = requestedStart + (durationSlots * SLOT_MINUTES)
    const hasConflict = scheduleList.some((booking) => {
      if (moment(booking.date).format('DD/MM/YYYY') !== bookingMoment.format('DD/MM/YYYY')) return false
      const existingHour = normalizeHourValue(booking.hour)
      // Agendamentos antigos fora da escala atual não bloqueiam a escala nova.
      if (!businessHours.includes(existingHour)) return false
      const bookingStart = timeToMinutes(existingHour)
      const bookingEnd = bookingStart + (getDurationSlots(booking) * SLOT_MINUTES)
      return requestedStart < bookingEnd && bookingStart < requestedEnd
    })

    if (hasConflict) {
      return res.status(400).send('Já existe um horário agendado para esta data e hora')
    }

    const payload = {
      ...req.body,
      hour: requestedHour,
      typeCut: {
        ...req.body.typeCut,
        time: durationSlots
      }
    }
    const scheduleModel = await schedule.create(payload)

    sendMessage(payload, scheduleModel._id)

    return res.send({ scheduleModel })

  } catch (err) {
    console.log('err', err)
    return res.status(400).send(err.message+req.body)
  }
})

router.put('/schedule/:id', async (req, res) => {
  try {
    const userModel = await schedule.findByIdAndUpdate(req.params.id, req.body, {
      returnOriginal: false
    });

    return res.send({ userModel });
  } catch (err) {
    return res.status(400).send(err.message)
  }
})

router.delete('/schedule/:id', async (req, res) => {
  try {
    const clientToken = 'F55e38689648f46de9912e392954af021S';

    const id = await schedule.findById(req.params.id)
    await schedule.findByIdAndDelete(req.params.id)
    axios.post('https://api.z-api.io/instances/3B80A4E1B7A6F00663A3CAEDFBA904AE/token/FE1D572D8EF8F335042FBF11/send-messages',
    {
      phone:id.user.phone,
      message:`Olá, ${id.user.name} seu agendamento foi cancelado com sucesso!

Hora: ${id.hour} Data: ${moment(id.date).format('DD/MM/YYYY')}

Qualquer dúvida estou à disposição!`
    },{
      headers: {
        'Client-Token': clientToken,
      },
    })
    return res.send(`Agenda excluida com sucesso! ${req.params.id}`)
  } catch (err) {
    return res.status(404).send(err.message)
  }
})

//return all schedules
router.get('/schedule/:id', async (req, res) => {
  try {
    const schedules = await schedule.findById(req.params.id)

    return res.send(schedules)
  } catch (err) {
    return res.send(err.message)

  }
})

const sendMessage = (data,id) => {
  const clientToken = 'F55e38689648f46de9912e392954af021S';

  axios.post('https://api.z-api.io/instances/3B80A4E1B7A6F00663A3CAEDFBA904AE/token/FE1D572D8EF8F335042FBF11/send-messages',
{
  phone:data.user.phone,
  message:`Olá, ${data.user.name} seu agendamento foi concluído com sucesso!
  
Serviço: ${data.typeCut && data.typeCut.title ? data.typeCut.title : '-'}
  
Preço: ${data.typeCut && data.typeCut.price ? data.typeCut.price : '-'}
  
Compareça ao local da barbearia às ${data.hour} da data ${moment(data.date).format('DD/MM/YYYY')}
  
Segue id do agendamento abaixo

Qualquer dúvida estou a disposição!`
},{
  headers: {
    'Client-Token': clientToken,
  },
}).then(response => {
    console.log('mensagem enviada com sucesso!')
    axios.post('https://api.z-api.io/instances/3B80A4E1B7A6F00663A3CAEDFBA904AE/token/FE1D572D8EF8F335042FBF11/send-messages',{
      phone:data.user.phone,
      message:id
    },{
      headers: {
        'Client-Token': clientToken,
      },
    }
    ).then(response => {

    })
}).catch(err => {

})
}

router.get('/infos',async (req,res) => {
  try{
    const filters = req.query
    let schedules = await schedule.find()
    if(filters){
       schedules = schedules.map((el) => {
        el.date = moment(el.date).format('DD/MM/YYYY')
        return el
      }).filter((filt) => {
        if (filters.search) {
          return (filt.user.name.toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
            || filt.user.phone.toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
            || filt.typeCut.title.toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
            || filt.typeCut.price.toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "")))
            || filt.id.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, "").includes(filters.search.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, ""))
        } else {
          return true
        }
  
      }).filter(filt2 => {
        if (filters.inicio) {
          const dateFormat = filt2.date.split('/')
          const date = new Date(dateFormat[2] + '-' + dateFormat[1] + '-' + dateFormat[0]).getTime()
  
          return (
            date >= new Date(filters.inicio).getTime()
            && date <= new Date(filters.fim).getTime()
          )
        } else {
          return true
        }
  
      })
    }
   
    const serviceDefinitions = [
      { id: 1, name: 'Cabelo', price: 40 },
      { id: 2, name: 'Cabelo e sobrancelha', price: 45 },
      { id: 3, name: 'Barba', price: 40 },
      { id: 4, name: 'Barba com vapor de ozônio', price: 50 },
      { id: 5, name: 'Cabelo e barba', price: 80 },
      { id: 6, name: 'Cabelo e barba com vapor de ozônio', price: 90 },
      { id: 7, name: 'Pezinho', price: 25 }
    ]
    const schedulesByService = serviceDefinitions.map((serviceDefinition) => ({
      ...serviceDefinition,
      schedules: schedules.filter((el) => el.typeCut && el.typeCut.id === serviceDefinition.id)
    }))
    const types = Object.fromEntries(schedulesByService.map((service) => [service.name, service.schedules.length]))
    const prices = Object.fromEntries(schedulesByService.map((service) => [service.name, service.schedules.length * service.price]))

    const bodyInfo = {
     typeService:{
      total: schedules.length,
      types
     },
     priceService: {
      total: Object.values(prices).reduce((total, value) => total + value, 0),
      types: prices
     }
    }
    res.send(bodyInfo)
  } catch(err) {
    return res.send(err.message)
  }
})
module.exports = app => app.use('', router)
