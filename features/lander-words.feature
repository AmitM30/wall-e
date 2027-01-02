@browser
Feature: Lunar Lander brings one idea at a time
  A child reads the end of a flight in five seconds: how it went, and what to try next.
  The rest waits behind "Look closer". No mission shows a word, a unit or a number
  before the mission that teaches it.

  Scenario: The end of a first landing is quick to read
    Given "Orbit", age 11, plays on the tablet
    When "Orbit" lands mission 1 on the tablet
    Then the end card on the tablet says "Soft landing" and "You landed gently."
    And apart from its badges and buttons it has at most 20 words, and no number
    And nothing of the flight can be read behind it

  Scenario: "Look closer" has the rest, and the way back changes nothing
    Given "Orbit", age 11, plays on the tablet
    And "Orbit" has landed mission 1 on the tablet
    When "Orbit" taps "Look closer" on the tablet
    Then the tablet shows how fast they fell and the fuel they used, without a sum or a unit
    When "Orbit" taps "Back" on the tablet
    Then the end card on the tablet is as it was
    And the voice on the tablet has named the new badges once

  Scenario: Numbers wait for the mission that measures
    Given "Orbit", age 11, plays on the tablet
    And "Orbit" has a star on missions 1 to 3 on the tablet
    When "Orbit" flies mission 3 on the tablet
    Then the flight on the tablet shows no speed in numbers and no forces
    When "Orbit" goes back to the hub on the tablet
    And "Orbit" flies mission 4 on the tablet
    Then the flight on the tablet shows the speed in m/s and the forces in newtons
